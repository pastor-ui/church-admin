"use client";

import {
  churchWeekSundayOptions,
  defaultChurchSunday,
  getChurchWeek,
  getFinanceWeekBasis,
  sundayOfChurchWeek,
  type ChurchWeek,
  type WeekBasis,
} from "@/lib/church-week";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Repeat,
  Image as ImageIcon,
  Flag,
  Sparkles,
  Search,
  MoreHorizontal,
  ArchiveRestore,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import {
  formatDotDate,
  formatShortDate,
  formatKRW,
  getDefaultBankAccountId,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import { setFinanceActiveMonth } from "@/modules/finance/active-month";
import { ExpenseWeekPicker } from "./ExpenseWeekPicker";
import { DatePickButton } from "@/components/DatePickButton";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import {
  UI_DATE_SHORTCUT_BTN,
  UI_DATE_SHORTCUT_BTN_COMPACT,
  UI_TOOLBAR_BTN_COMPACT,
  UI_TOOLBAR_ICON,
} from "@/lib/ui-tokens";
import type { ExpenseRecord } from "../types";
import { getExpenseSubItem, isRedundantExpenseMemo, sanitizeExpenseMemo } from "../memo";
import {
  AUTO_MATCH_SOURCE_LABELS,
  buildExpenseHistoryIndex,
  classifyExpenseMemo,
  type AutoMatchSource,
} from "../auto-classify";
import { ExpenseEditModal } from "./ExpenseEditModal";
import { ExpenseTrashModal } from "./ExpenseTrashModal";
import { RecurringTemplatesModal } from "./RecurringTemplatesModal";

/** 교회 주간 — 주간은 그 안의 주일로 부르고, 월(yearMonth)도 주일 기준 */
function getWeekBounds(anchorISO: string, basis: WeekBasis) {
  const wk = getChurchWeek(anchorISO, basis);
  return {
    sundayISO: wk.sundayISO,
    startISO: wk.startISO,
    endISO: wk.endISO,
    yearMonth: wk.sundayISO.slice(0, 7),
    label: wk.label,
  };
}

/** 날짜 칸을 치는 도중의 값(예: 0002년)은 빼고, 실제로 쓸 수 있는 날짜인지 */
function isUsableDate(iso: string): boolean {
  return /^(19|20)\d{2}-\d{2}-\d{2}$/.test(iso);
}

/**
 * 해가 바뀌는 주간이면 두 해의 날짜 선택지 (아니면 null)
 *  - 주일이 든 해는 그 주일, 다른 해는 12월 31일 또는 1월 1일. 이미 적힌 날짜의 해는 그 날짜 그대로
 */
function getNewYearChoices(dateISO: string, week: ChurchWeek) {
  const [oldYear, newYear] = [week.startISO.slice(0, 4), week.endISO.slice(0, 4)];
  if (oldYear === newYear) return null;
  const pick = (year: string, boundaryISO: string) => ({
    year,
    date: dateISO.startsWith(year)
      ? dateISO
      : week.sundayISO.startsWith(year)
      ? week.sundayISO
      : boundaryISO,
  });
  return [pick(oldYear, `${oldYear}-12-31`), pick(newYear, `${newYear}-01-01`)];
}

type InlineEditField = "memo" | "amount";

/**
 * 분류 선택 상태
 *  - none   : 자동 분류 대기 (저장 직후·소항목 전부 지움)
 *  - auto   : 소항목으로 자동 분류됨
 *  - soft   : 소항목 입력 전에 분류 버튼을 고름 → 소항목의 과거 내역·키워드 매칭이 있으면 바뀔 수 있음
 *  - manual : 소항목 입력 후 분류 버튼을 직접 고름 → 이 건 저장 전까지 고정
 */
type CategorySource = "none" | "auto" | "soft" | "manual";

/** 과거 내역에서 추출한 내용의 대괄호 표기 정리: `[교회전기]` → `교회전기`, `[운행] 주유비` → `운행 주유비` */
/** × 이후 다시 자주 쓰는 지출로 올라오기 위한 최소 신규 입력 횟수 */
const FREQUENT_REAPPEAR_MIN = 2;
/** 4-2.11(영구 숨김) 시절 × 기록의 리셋 기준 시각 */
const LEGACY_FREQUENT_RESET_AT = "2026-12-17T23:59:59.000Z";

function cleanFrequentMemo(memo: string): string {
  return memo.replace(/[\[\]［］【】]/g, " ").replace(/\s+/g, " ").trim();
}

export function ExpenseRecordTab({
  initialDate,
}: {
  /** 재정 관리 메인 주간 요약 모달에서 넘어온 기준 주일 (`?date=YYYY-MM-DD`) — 그 주간을 자동 선택 */
  initialDate?: string;
} = {}) {
  const {
    expenses,
    deletedExpenses,
    settings,
    addExpense,
    updateExpense,
    updateSettings,
    guardFinanceDates,
  } = useChurchStore();

  // 주간 선택 목록: 맨 위 오늘이 속한 주간(`이번 주`) + 기본 주일(오늘 이하 가장 최근 주일)부터 과거 16주
  //  - 월요일~주일 교회, 2026-12-18(금) → 12.20(이번 주) · 12.13(기본 선택) · 12.06 …
  //  - 주일~토요일 교회, 2026-12-18(금) → 12.13(이번 주 · 기본 선택) · 12.06 …
  const weekBasis = getFinanceWeekBasis(settings);
  const { latestSunday, defaultSunday, weekSundays } = useMemo(() => {
    const today = getTodayISO();
    return {
      latestSunday: sundayOfChurchWeek(today, weekBasis),
      defaultSunday: defaultChurchSunday(today),
      weekSundays: churchWeekSundayOptions(16, weekBasis, today),
    };
  }, [weekBasis]);
  const [weekAnchor, setWeekAnchor] = useState<string>(defaultSunday);
  const [scopeMode, setScopeMode] = useState<"week" | "month">("week");
  const [searchQuery, setSearchQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<string>("all");

  const weekBounds = useMemo(
    () => getWeekBounds(weekAnchor, weekBasis),
    [weekAnchor, weekBasis]
  );
  const defaultAccountId = getDefaultBankAccountId(settings.bankAccounts);
  const inlineAmountCommittedRef = useRef(false);
  const [editingDateId, setEditingDateId] = useState<string | null>(null);

  // 과거 지출 기록 빈도·최신순 기반 '자주 쓰는 지출' 원클릭 칩 5개 자동 추출
  // (대괄호 표기 정리 · ×는 영구 숨김이 아니라 '빈도 리셋': 누른 시점 이후 새로
  //  입력된 건이 FREQUENT_REAPPEAR_MIN 회 이상 쌓이면 다시 후보로 올라옴)
  const frequentResetAt = useMemo(() => {
    const map = new Map<string, string>(
      Object.entries(settings.frequentExpenseResets ?? {})
    );
    // 4-2.11 영구 숨김 목록은 기능 배포일 기준 리셋으로 간주
    for (const key of settings.hiddenFrequentExpenseKeys ?? []) {
      if (!map.has(key)) map.set(key, LEGACY_FREQUENT_RESET_AT);
    }
    return map;
  }, [settings.frequentExpenseResets, settings.hiddenFrequentExpenseKeys]);
  const frequentExpenseChips = useMemo(() => {
    const stats = new Map<
      string,
      {
        key: string;
        memo: string;
        categoryId: string;
        groupName: string;
        categoryName: string;
        count: number;
        latestDate: string;
      }
    >();
    // 숨김 항목은 최근 내용 추천에서도 제외
    const validCatIds = new Set(
      settings.expenseCategories.filter((c) => !c.isHidden).map((c) => c.id)
    );
    for (const ex of expenses) {
      // 소항목이 비었거나 중분류명과 같으면 `분류ID::` 한 칩으로 묶고 중분류 이름만 표시
      const m = cleanFrequentMemo(getExpenseSubItem(ex));
      if (!validCatIds.has(ex.categoryId)) continue;
      // 사례비 등 고정급여보다 일상 지출 우선
      if (ex.taxType !== "일반") continue;
      const key = `${ex.categoryId}::${m}`;
      const resetAt = frequentResetAt.get(key);
      // 리셋 이후 '입력된' 건만 집계 (입력 시각이 없으면 지출일 기준)
      if (resetAt && (ex.createdAt || `${ex.date}T23:59:59`) <= resetAt) continue;
      const cur = stats.get(key);
      if (cur) {
        cur.count += 1;
        if (ex.date > cur.latestDate) cur.latestDate = ex.date;
      } else {
        stats.set(key, {
          key,
          memo: m,
          categoryId: ex.categoryId,
          groupName: ex.groupName,
          categoryName: ex.categoryName,
          count: 1,
          latestDate: ex.date,
        });
      }
    }
    return Array.from(stats.values())
      .filter(
        (st) => !frequentResetAt.has(st.key) || st.count >= FREQUENT_REAPPEAR_MIN
      )
      .sort((a, b) =>
        b.count !== a.count
          ? b.count - a.count
          : b.latestDate.localeCompare(a.latestDate)
      )
      .slice(0, 5);
  }, [expenses, settings.expenseCategories, frequentResetAt]);

  const hideFrequentChip = (key: string, memo: string) => {
    updateSettings({
      frequentExpenseResets: {
        ...(settings.frequentExpenseResets ?? {}),
        [key]: new Date().toISOString(),
      },
      // 예전 영구 숨김 목록에서는 빼서 리셋 방식으로 일원화
      hiddenFrequentExpenseKeys: (settings.hiddenFrequentExpenseKeys ?? []).filter(
        (k) => k !== key
      ),
    });
    showToast(
      `'${memo}'을(를) 목록에서 치웠습니다. 앞으로 ${FREQUENT_REAPPEAR_MIN}회 이상 다시 입력하면 자동으로 돌아옵니다.`
    );
  };

  // 대분류 > 중분류 그룹화
  const expenseGroups = useMemo(() => {
    const map: Record<string, typeof settings.expenseCategories> = {};
    const order: string[] = [];
    // 지출 입력 버튼·분류 선택에는 사용 중 항목만 (숨김 제외)
    for (const cat of settings.expenseCategories) {
      if (cat.isHidden) continue;
      if (!map[cat.groupName]) {
        order.push(cat.groupName);
        map[cat.groupName] = [];
      }
      map[cat.groupName].push(cat);
    }
    return order.map((groupName) => ({ groupName, items: map[groupName] }));
  }, [settings.expenseCategories]);

  const activeExpenseCatIds = useMemo(
    () => new Set(expenseGroups.flatMap((g) => g.items.map((c) => c.id))),
    [expenseGroups]
  );

  // 빠른 입력 바 상태
  const [pickedMajorGroup, setPickedMajorGroup] = useState<string>(
    expenseGroups[0]?.groupName ?? ""
  );
  const [rowDate, setRowDate] = useState<string>(weekBounds.sundayISO);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [categorySource, setCategorySource] = useState<CategorySource>("none");
  const [autoMatchedLabel, setAutoMatchedLabel] = useState<{
    label: string;
    source: AutoMatchSource;
  } | null>(null);
  const [memoInput, setMemoInput] = useState("");
  const [amount, setAmount] = useState<number>(0);

  // 방금 추가한 행 하이라이트
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);

  // 표 인라인 수정 상태
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: InlineEditField;
  } | null>(null);
  const [inlineText, setInlineText] = useState("");
  const [inlineAmount, setInlineAmount] = useState(0);

  // Modals & UI feedback
  const [editingRecord, setEditingRecord] = useState<ExpenseRecord | null>(
    null
  );
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [zoomedReceipt, setZoomedReceipt] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const memoInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // 주간 선택·전환(드롭다운·최근 4주·날짜 점프·메인 모달 연동) 시 빠른 입력 날짜 = 선택한 기준 주일
  const selectWeek = (anyDateISO: string) => {
    const sunday = sundayOfChurchWeek(anyDateISO, weekBasis);
    setWeekAnchor(sunday);
    setRowDate(sunday);
    setScopeMode("week");
  };

  // 날짜 칸에서 직접 바꾸면 그 날짜가 들어가는 주간으로 화면도 함께 이동 (방금 적은 지출이 표에서 사라져 보이지 않게)
  const changeRowDate = (next: string) => {
    setRowDate(next);
    if (!isUsableDate(next)) return;
    const sunday = sundayOfChurchWeek(next, weekBasis);
    if (scopeMode === "month" && next.slice(0, 7) === weekBounds.yearMonth) {
      // 월간 보기 중 같은 달 안의 날짜면 월간 표를 그대로 둠
      if (sunday.slice(0, 7) === weekBounds.yearMonth) setWeekAnchor(sunday);
      return;
    }
    setWeekAnchor(sunday);
    setScopeMode("week");
  };

  // 입력할 날짜의 주간 안내: 주일 날짜면 위의 주간 표시로 충분하므로 평일 날짜이거나 해가 바뀌는 주일 때만
  const rowWeek = isUsableDate(rowDate) ? getChurchWeek(rowDate, weekBasis) : null;
  const rowYear = rowDate.slice(0, 4);
  const newYearChoices = rowWeek ? getNewYearChoices(rowDate, rowWeek) : null;

  useEffect(() => {
    if (initialDate) selectWeek(initialDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDate]);

  // 재정 관리 헤더의 월 잠금 버튼이 지금 보고 있는 달을 따라가도록 공유
  useEffect(() => {
    setFinanceActiveMonth(weekBounds.yearMonth);
  }, [weekBounds.yearMonth]);

  // 소항목 자동 분류 3단계: 과거 지출 내역 학습 → 항목 이름·키워드 → 기본 유의어 (활성 중분류만)
  const activeCategories = useMemo(
    () => expenseGroups.flatMap((g) => g.items),
    [expenseGroups]
  );
  const historyIndex = useMemo(
    () => buildExpenseHistoryIndex(expenses, activeExpenseCatIds),
    [expenses, activeExpenseCatIds]
  );
  const findAutoCategory = (
    memoText: string,
    maxSource?: AutoMatchSource
  ) => classifyExpenseMemo(memoText, activeCategories, historyIndex, { maxSource });

  const applyAutoMatch = (val: string, source: CategorySource) => {
    // 직접 고른 분류(soft)는 교회 데이터 근거(과거 내역·키워드)가 있을 때만 바꿈
    const matched = findAutoCategory(val, source === "soft" ? "keyword" : undefined);
    if (matched) {
      setSelectedCategoryId(matched.category.id);
      setPickedMajorGroup(matched.category.groupName);
      setCategorySource("auto");
      setAutoMatchedLabel({
        label: `${matched.category.groupName} > ${matched.category.name}`,
        source: matched.source,
      });
    } else if (source === "auto") {
      // 앞 글자로 잡혔던 자동 분류가 더는 맞지 않으면 대기 상태로
      setSelectedCategoryId("");
      setCategorySource("none");
      setAutoMatchedLabel(null);
    }
  };

  const handleSelectCategoryItem = (catId: string) => {
    const cat = settings.expenseCategories.find((c) => c.id === catId);
    if (!cat) return;
    setSelectedCategoryId(cat.id);
    setPickedMajorGroup(cat.groupName);
    // 소항목을 친 뒤에 고르면 이 건 저장 전까지 고정, 먼저 고르면 소항목 매칭으로 바뀔 수 있음
    setCategorySource(memoInput.trim() ? "manual" : "soft");
    setAutoMatchedLabel(null);
    setTimeout(
      () => (memoInput.trim() ? amountInputRef : memoInputRef).current?.focus(),
      20
    );
  };

  const handleMemoChange = (val: string) => {
    setMemoInput(val);
    if (!val.trim()) {
      // 소항목을 전부 지우면 자동 분류 다시 활성화 (자동으로 잡힌 분류는 해제, 직접 고른 분류는 유지)
      if (categorySource === "auto") {
        setSelectedCategoryId("");
        setCategorySource("none");
      } else if (categorySource === "manual") {
        setCategorySource("soft");
      }
      setAutoMatchedLabel(null);
      return;
    }
    if (categorySource === "manual") return;
    applyAutoMatch(val, categorySource);
  };

  const selectedCategoryObj = useMemo(
    () => settings.expenseCategories.find((c) => c.id === selectedCategoryId),
    [settings.expenseCategories, selectedCategoryId]
  );
  const memoRedundant =
    !!selectedCategoryObj &&
    memoInput.trim() !== "" &&
    isRedundantExpenseMemo(memoInput, selectedCategoryObj.name);

  const commitQuickExpense = (overrideAmount?: number) => {
    const finalAmount = overrideAmount ?? amount;
    if (finalAmount <= 0) {
      amountInputRef.current?.focus();
      return;
    }

    let cat = selectedCategoryObj;
    if (!cat && memoInput.trim()) {
      cat = findAutoCategory(memoInput)?.category;
    }
    if (!cat) {
      // 임의의 첫 항목으로 저장하지 않고 분류 선택을 요청
      showToast("세부 항목(중분류)을 선택하거나 소항목을 입력해 주세요.");
      memoInputRef.current?.focus();
      return;
    }
    // 결재 완료(확인 잠금)된 달이면 입력값을 지우지 않고 안내만
    if (guardFinanceDates([rowDate || weekBounds.sundayISO])) return;

    const created = addExpense({
      date: rowDate || weekBounds.sundayISO,
      categoryId: cat.id,
      groupName: cat.groupName,
      categoryName: cat.name,
      taxType: cat.taxType,
      accountId: defaultAccountId, // 운영 지출은 주통장 출금
      amount: finalAmount,
      // 소항목은 선택: 비었거나 중분류 이름과 같으면 빈 값으로 저장 (중복 표기 방지)
      memo: sanitizeExpenseMemo(memoInput, cat.name),
    });

    setLastAddedId(created.id);
    setTimeout(() => {
      setLastAddedId((curr) => (curr === created.id ? null : curr));
    }, 2600);

    // 저장 직후에는 항상 '자동 분류 대기'로 초기화 → 다음 소항목을 치자마자 다시 자동 분류
    setSelectedCategoryId("");
    setCategorySource("none");
    setAutoMatchedLabel(null);
    setMemoInput("");
    setAmount(0);
    showToast(`${cat.groupName} > ${cat.name} ${formatKRW(finalAmount)} 저장됨`);
    setTimeout(() => memoInputRef.current?.focus(), 20);
  };

  // Filtered expense rows for selected week or month
  const visibleRows = useMemo(() => {
    return [...expenses]
      .filter((e) => {
        if (scopeMode === "week") {
          if (e.date < weekBounds.startISO || e.date > weekBounds.endISO) {
            return false;
          }
        } else {
          if (!e.date.startsWith(weekBounds.yearMonth)) return false;
        }
        if (groupFilter !== "all" && e.groupName !== groupFilter) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const hit =
            e.memo.toLowerCase().includes(q) ||
            e.categoryName.toLowerCase().includes(q) ||
            e.groupName.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
      });
  }, [expenses, scopeMode, weekBounds, groupFilter, searchQuery]);

  const visibleTotal = useMemo(
    () => visibleRows.reduce((s, e) => s + e.amount, 0),
    [visibleRows]
  );

  const activeSubCategories =
    expenseGroups.find((g) => g.groupName === pickedMajorGroup)?.items ?? [];

  // 표 인라인 수정 헬퍼
  const startInlineEdit = (ex: ExpenseRecord, field: InlineEditField) => {
    setEditingCell({ id: ex.id, field });
    if (field === "memo") {
      setInlineText(getExpenseSubItem(ex));
    } else {
      inlineAmountCommittedRef.current = false;
      setInlineAmount(ex.amount);
    }
  };

  const saveInlineDate = (ex: ExpenseRecord, next: string) => {
    if (!next) return;
    setEditingDateId(null);
    if (!updateExpense(ex.id, { date: next })) return;
    const wk = getChurchWeek(next, weekBasis);
    showToast(
      scopeMode === "week" && wk.sundayISO !== weekBounds.sundayISO
        ? `지출 일자를 바꿔 ${wk.label}으로 옮겼습니다.`
        : "지출 일자가 저장되었습니다."
    );
  };

  const saveInlineMemo = (ex: ExpenseRecord) => {
    const next = sanitizeExpenseMemo(inlineText, ex.categoryName);
    setEditingCell(null);
    if (next === getExpenseSubItem(ex)) return;
    if (!updateExpense(ex.id, { memo: next })) return;
    showToast(next ? "소항목이 즉시 저장되었습니다." : "소항목을 비웠습니다. (중분류 단독)");
  };

  const saveInlineAmount = (ex: ExpenseRecord, nextVal: number) => {
    if (inlineAmountCommittedRef.current) return;
    inlineAmountCommittedRef.current = true;
    setEditingCell(null);
    if (nextVal <= 0 || nextVal === ex.amount) return;
    if (!updateExpense(ex.id, { amount: nextVal })) return;
    showToast("지출 금액이 즉시 저장되었습니다.");
  };

  return (
    <div className="w-full min-w-0 max-w-full overflow-x-clip space-y-4">
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 rounded-xl bg-slate-900 text-white px-4 py-3 text-xs sm:text-sm font-semibold shadow-xl flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-rose-400 shrink-0" />
          {toast}
        </div>
      )}

      {/* 1. 통합 지출 입력 카드: 상단 주간 헤더 바 → 자주 쓰는 지출 → 대분류 → 세부 항목 → 날짜·내용·금액·추가 */}
      <div className="bg-white rounded-2xl border border-slate-300 border-t-2 border-t-rose-500/80 shadow-sm overflow-visible">
        <div className="px-4 py-3 bg-rose-50/30 border-b border-slate-200 rounded-t-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 min-w-0 max-w-full xl:shrink-0">
              <ExpenseWeekPicker
                weekSunday={weekBounds.sundayISO}
                sundays={weekSundays}
                latestSunday={latestSunday}
                weekBasis={weekBasis}
                monthLabel={
                  scopeMode === "month"
                    ? `${weekBounds.yearMonth.replace("-", "년 ")}월 전체`
                    : undefined
                }
                onSelect={selectWeek}
              />
              <div className="flex flex-wrap xl:flex-nowrap items-center gap-1">
                {weekSundays
                  .filter((d) => d <= defaultSunday)
                  .slice(0, 4)
                  .map((d, idx) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => selectWeek(d)}
                      className={`${UI_DATE_SHORTCUT_BTN_COMPACT} ${
                        idx === 3
                    ? "xl:hidden 2xl:inline-flex"
                    : idx === 2
                    ? "xl:max-[1439px]:hidden"
                    : ""
                      } ${
                        scopeMode === "week" && weekBounds.sundayISO === d
                          ? "bg-rose-700 text-white shadow-xs"
                          : "bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      {formatShortDate(d)}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() =>
                    setScopeMode((m) => (m === "week" ? "month" : "week"))
                  }
                  title={scopeMode === "month" ? "주간 보기로 돌아가기" : "이 달 전체 지출 보기"}
                  className={`${UI_DATE_SHORTCUT_BTN} xl:px-2.5 border ${
                    scopeMode === "month"
                      ? "bg-rose-700 text-white border-rose-700 shadow-xs"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  월간 전체
                </button>
                <DatePickButton
                  tone="rose"
                  value={weekBounds.sundayISO}
                  onPick={selectWeek}
                  labelClassName="xl:hidden 2xl:inline"
                />
              </div>
            </div>

            <div className="flex flex-wrap xl:flex-nowrap items-center justify-end gap-1 min-w-0 max-w-full xl:shrink-0">
              <button
                type="button"
                onClick={() => setIsTemplatesOpen(true)}
                className={`${UI_TOOLBAR_BTN_COMPACT} bg-white hover:bg-rose-50/60 border border-slate-300 text-slate-800`}
              >
                <Repeat className={`${UI_TOOLBAR_ICON} text-rose-600`} />
                고정 지출 불러오기
              </button>
              <button
                type="button"
                onClick={() => setIsTrashOpen(true)}
                className={`${UI_TOOLBAR_BTN_COMPACT} bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700`}
              >
                <ArchiveRestore className={UI_TOOLBAR_ICON} />
                삭제 기록 ({deletedExpenses.length})
              </button>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 space-y-2.5 rounded-b-2xl">
          {frequentExpenseChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-100">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 mr-1 whitespace-nowrap">
                <Zap className="w-3.5 h-3.5 text-rose-600" />
                자주 쓰는 지출:
              </span>
              {frequentExpenseChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center rounded-full bg-rose-50/70 border border-rose-200/90 text-rose-900 text-xs font-semibold overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategoryId(chip.categoryId);
                      setPickedMajorGroup(chip.groupName);
                      setCategorySource("manual");
                      setAutoMatchedLabel(null);
                      setMemoInput(chip.memo);
                      setTimeout(() => amountInputRef.current?.focus(), 20);
                    }}
                    title={`${chip.groupName} > ${chip.categoryName}로 바로 채우고 금액 입력`}
                    className="pl-3 pr-1.5 py-1 hover:bg-rose-100 transition-colors whitespace-nowrap"
                  >
                    {chip.memo || chip.categoryName}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      hideFrequentChip(chip.key, chip.memo || chip.categoryName)
                    }
                    aria-label={`${chip.memo || chip.categoryName} 자주 쓰는 지출에서 지우기`}
                    title="자주 쓰는 지출에서 지우기"
                    className="pl-1 pr-2 py-1 text-rose-400 hover:text-rose-800 hover:bg-rose-100 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 mr-1">
              대분류:
            </span>
            {expenseGroups.map((grp) => (
              <button
                key={grp.groupName}
                type="button"
                onClick={() => setPickedMajorGroup(grp.groupName)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  pickedMajorGroup === grp.groupName
                    ? "bg-rose-700 text-white border-rose-700 shadow-xs"
                    : "bg-slate-50 text-slate-700 border-slate-300 hover:bg-rose-50/50 hover:border-rose-200"
                }`}
              >
                {grp.groupName}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-500 mr-1">
              세부 항목:
            </span>
            {activeSubCategories.map((item) => {
              const active = selectedCategoryId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (active) {
                      // 한 번 더 누르면 선택 해제 → 소항목 자동 분류로 복귀
                      setSelectedCategoryId("");
                      setCategorySource("none");
                      setAutoMatchedLabel(null);
                      if (memoInput.trim()) applyAutoMatch(memoInput, "none");
                      return;
                    }
                    handleSelectCategoryItem(item.id);
                  }}
                  title={active ? "다시 누르면 선택 해제 (자동 분류)" : undefined}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    active
                      ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                      : "bg-white text-slate-700 border-slate-300 hover:border-rose-300 hover:bg-rose-50/40"
                  }`}
                >
                  {item.name}
                  {item.taxType !== "일반" ? ` (${item.taxType})` : ""}
                </button>
              );
            })}
          </div>

          <div className="pt-2.5 border-t border-slate-100 space-y-2">
            {(autoMatchedLabel || memoRedundant) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {autoMatchedLabel && (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold"
                    title="다른 분류면 세부 항목 버튼을 직접 누르세요 (이 건 저장 전까지 고정)"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-rose-600" />
                    자동 분류({AUTO_MATCH_SOURCE_LABELS[autoMatchedLabel.source]}):{" "}
                    {autoMatchedLabel.label}
                  </span>
                )}
                {memoRedundant && (
                  <span className="text-[12px] font-semibold text-slate-500">
                    중분류 이름과 같은 소항목은 비워서 저장됩니다
                  </span>
                )}
              </div>
            )}
            {/* 한 줄 빠른 지출 입력 (세부 항목 바로 아래) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
            <div className="md:col-span-2">
              <input
                type="date"
                value={rowDate}
                onChange={(e) => changeRowDate(e.target.value)}
                aria-label="지출 날짜"
                className="w-full h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold tabular-nums text-slate-800 focus:outline-none focus:border-slate-700"
              />
            </div>
            {/* 이 날짜가 들어가는 주간 — 모바일은 날짜 바로 아래, PC는 입력 줄 아래 */}
            {newYearChoices ? (
              <div
                role="group"
                aria-label="어느 해 지출인지 고르기"
                className="md:order-last md:col-span-12 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-950"
              >
                <span className="font-semibold break-keep">
                  해가 바뀌는 주입니다. 어느 해 지출인가요?
                </span>
                {newYearChoices.map((c) => {
                  const active = c.year === rowYear;
                  return (
                    <button
                      key={c.year}
                      type="button"
                      aria-pressed={active}
                      onClick={() => changeRowDate(c.date)}
                      className={`rounded-lg border px-2.5 py-1 font-bold tabular-nums whitespace-nowrap transition-colors ${
                        active
                          ? "bg-amber-700 border-amber-700 text-white"
                          : "bg-white border-amber-300 text-amber-900 hover:bg-amber-100"
                      }`}
                    >
                      {c.year}년 ({formatShortDate(c.date)})
                    </button>
                  );
                })}
              </div>
            ) : (
              rowWeek &&
              rowDate !== rowWeek.sundayISO && (
                <p className="md:order-last md:col-span-12 text-[13px] font-semibold text-slate-600 tabular-nums break-keep">
                  {formatShortDate(rowDate)} 지출은{" "}
                  <strong className="text-rose-700">{rowWeek.label}</strong>에 들어갑니다.
                </p>
              )
            )}

            <div className="md:col-span-5">
              <input
                ref={memoInputRef}
                type="text"
                value={memoInput}
                onChange={(e) => handleMemoChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    amountInputRef.current?.focus();
                  }
                }}
                placeholder={
                  selectedCategoryObj
                    ? `소항목 (선택 · 비우면 '${selectedCategoryObj.name}'만 저장)`
                    : "소항목 / 내용 (예: 주일 커피 원두, 전기요금)"
                }
                className="w-full h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
              />
            </div>

            <div className="md:col-span-4">
              <KoreanAmountInput
                ref={amountInputRef}
                value={amount}
                onChange={setAmount}
                onEnter={(parsed) => commitQuickExpense(parsed)}
                placeholder="금액 (예: 3.5만, 15만)"
                compactHint
                className="border border-slate-300 focus:border-rose-500 py-2.5 text-base font-extrabold focus:ring-rose-500/15"
              />
            </div>

            <div className="md:col-span-1">
              <button
                type="button"
                onClick={() => commitQuickExpense()}
                disabled={amount <= 0}
                className="w-full h-[46px] inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-extrabold disabled:bg-slate-200 disabled:text-slate-400 transition-colors shadow-xs whitespace-nowrap px-2"
              >
                <Plus className="w-4 h-4" />
                추가
              </button>
            </div>
          </div>
          </div>
        </div>
      </div>

      {/* 4. 주간 지출 총 내역 표 (표 안에서 즉시 인라인 수정) */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden min-w-0 max-w-full">
        <div className="px-4 py-3.5 border-b border-slate-300 bg-slate-100/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
            <h2 className="text-base font-extrabold text-slate-900 mr-1 whitespace-nowrap">
              {scopeMode === "week" ? "주간 지출 내역" : "월간 지출 내역"}
            </h2>
            <div className="relative flex-1 max-w-[210px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="내용 · 항목 검색"
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-800"
              />
            </div>
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="all">대분류 필터: 전체</option>
              {expenseGroups.map((g) => (
                <option key={g.groupName} value={g.groupName}>
                  {g.groupName}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-700 shrink-0 flex items-baseline gap-1.5">
            <span>
              표시 <strong className="text-slate-900">{visibleRows.length}건</strong> · 합계
            </span>
            <strong className="text-rose-700 tabular-nums text-lg sm:text-xl font-extrabold">
              {formatKRW(visibleTotal)}
            </strong>
          </div>
        </div>

        {/* 모바일(md 미만): 2줄 카드 리스트 (1줄 일자·분류·배지·⋯ / 2줄 소항목·내용 + 금액, 모두 탭하여 인라인 수정) */}
        <ul className="md:hidden divide-y divide-slate-200">
          {visibleRows.length === 0 ? (
            <li className="py-10 px-4 text-center text-sm text-slate-400">
              해당 기간에 입력된 지출 내역이 없습니다. 위 빠른 지출 입력 바에서
              바로 기록해 보세요.
            </li>
          ) : (
            visibleRows.map((ex) => {
              const isNewHighlight = lastAddedId === ex.id;
              const isEditingMemo =
                editingCell?.id === ex.id && editingCell.field === "memo";
              const isEditingAmount =
                editingCell?.id === ex.id && editingCell.field === "amount";
              return (
                <li
                  key={ex.id}
                  className={`px-3 py-2 space-y-1 transition-colors ${
                    isNewHighlight ? "bg-rose-100/75" : "odd:bg-white even:bg-slate-50/50"
                  }`}
                >
                  {/* 1줄: 일자 + 분류(대분류>항목) + 과세/특이 배지 + ⋯ */}
                  <div className="flex items-center gap-1.5 min-w-0">
                    {editingDateId === ex.id ? (
                      <input
                        autoFocus
                        type="date"
                        value={ex.date}
                        onBlur={() => setEditingDateId(null)}
                        onChange={(e) => {
                          saveInlineDate(ex, e.target.value);
                        }}
                        className="shrink-0 w-[132px] rounded-lg border border-rose-400 bg-white px-1.5 py-1 text-xs font-semibold tabular-nums text-slate-800 focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingDateId(ex.id)}
                        title="탭하여 지출 일자 수정"
                        className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-xs font-bold tabular-nums text-slate-700 transition-colors"
                      >
                        {formatShortDate(ex.date)}
                      </button>
                    )}
                    <select
                      aria-label="지출 분류 변경"
                      value={ex.categoryId}
                      onChange={(e) => {
                        const nextCat = settings.expenseCategories.find(
                          (c) => c.id === e.target.value
                        );
                        if (!nextCat) return;
                        updateExpense(ex.id, {
                          categoryId: nextCat.id,
                          groupName: nextCat.groupName,
                          categoryName: nextCat.name,
                          taxType: nextCat.taxType,
                        });
                        showToast(
                          `분류가 '${nextCat.groupName} > ${nextCat.name}'으로 변경되었습니다.`
                        );
                      }}
                      className="min-w-0 flex-1 truncate rounded-md border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-xs font-bold text-slate-900 cursor-pointer focus:outline-none focus:border-slate-700"
                    >
                      {!activeExpenseCatIds.has(ex.categoryId) && (
                        <option value={ex.categoryId}>
                          {ex.groupName} &gt; {ex.categoryName} (숨김)
                        </option>
                      )}
                      {expenseGroups.map((grp) => (
                        <optgroup key={grp.groupName} label={grp.groupName}>
                          {grp.items.map((item) => (
                            <option key={item.id} value={item.id}>
                              {grp.groupName} &gt; {item.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    {ex.taxType !== "일반" && (
                      <span
                        className={`shrink-0 whitespace-nowrap text-[11px] font-bold px-1.5 py-0.5 rounded ${
                          ex.taxType === "과세"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-900"
                        }`}
                      >
                        {ex.taxType}
                      </span>
                    )}
                    {ex.reportHighlight && (
                      <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                        <Flag className="w-2.5 h-2.5" />
                        특이
                      </span>
                    )}
                    {ex.receiptImageDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomedReceipt({
                            url: ex.receiptImageDataUrl!,
                            title: `${ex.date} ${ex.categoryName}`,
                          })
                        }
                        title="영수증 사진 보기"
                        className="shrink-0 p-1 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingRecord(ex)}
                      title="영수증 첨부 · 특이사항 · 안전 삭제"
                      className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>

                  {/* 2줄: 소항목/내용(전체 너비) + 우측 굵은 금액 */}
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      {isEditingMemo ? (
                        <input
                          autoFocus
                          type="text"
                          value={inlineText}
                          onChange={(e) => setInlineText(e.target.value)}
                          onBlur={() => saveInlineMemo(ex)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              saveInlineMemo(ex);
                            } else if (e.key === "Escape") {
                              setEditingCell(null);
                            }
                          }}
                          className="w-full rounded-lg border-2 border-rose-500 bg-white px-2 py-1 text-sm font-semibold text-slate-900 focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => startInlineEdit(ex, "memo")}
                          title="탭하여 소항목 추가·수정 (비우면 중분류 단독)"
                          className="w-full text-left rounded-lg px-1 py-0.5 -mx-1 hover:bg-rose-50/80 transition-colors text-sm text-slate-800 font-medium break-words"
                        >
                          {getExpenseSubItem(ex) || (
                            <span className="text-slate-300 font-normal">-</span>
                          )}
                        </button>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      {isEditingAmount ? (
                        <div
                          className="w-36"
                          onBlur={(e) => {
                            if (
                              !e.currentTarget.contains(e.relatedTarget as Node)
                            ) {
                              saveInlineAmount(ex, inlineAmount);
                            }
                          }}
                        >
                          <KoreanAmountInput
                            autoFocus
                            value={inlineAmount}
                            onChange={setInlineAmount}
                            onEnter={(parsed) => saveInlineAmount(ex, parsed)}
                            onEscape={() => {
                              inlineAmountCommittedRef.current = true;
                              setEditingCell(null);
                            }}
                            showHint={false}
                            ariaLabel="지출 금액 인라인 수정"
                            className="w-full rounded-lg border-2 border-rose-500 bg-white px-2 py-1 text-right font-extrabold text-sm text-slate-900"
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startInlineEdit(ex, "amount")}
                          title="탭하여 금액 바로 수정"
                          className="whitespace-nowrap rounded-lg px-1.5 py-0.5 hover:bg-rose-50/80 transition-colors"
                        >
                          <span className="tabular-nums font-bold text-[15px] text-rose-800">
                            {formatKRW(ex.amount)}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })
          )}
        </ul>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm min-w-[720px]">
            <thead>
              <tr className="text-xs font-bold text-slate-700">
                <th className="py-2 px-3 w-32 whitespace-nowrap">일자</th>
                <th className="py-2 px-3 w-64 min-w-[240px] whitespace-nowrap">
                  분류 (대분류 &gt; 항목)
                </th>
                <th className="py-2 px-3">소항목 / 세부 내용 (클릭 수정)</th>
                <th className="py-2 px-3 w-36 text-right whitespace-nowrap">
                  금액 (클릭 수정)
                </th>
                <th className="py-2 px-3 w-28 text-center whitespace-nowrap">
                  영수증·더보기
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-sm text-slate-400"
                  >
                    해당 기간에 입력된 지출 내역이 없습니다. 위 빠른 지출 입력
                    바에서 바로 기록해 보세요.
                  </td>
                </tr>
              ) : (
                visibleRows.map((ex) => {
                  const isNewHighlight = lastAddedId === ex.id;
                  const isEditingMemo =
                    editingCell?.id === ex.id && editingCell.field === "memo";
                  const isEditingAmount =
                    editingCell?.id === ex.id && editingCell.field === "amount";

                  return (
                    <tr
                      key={ex.id}
                      className={`transition-colors ${
                        isNewHighlight
                          ? "bg-rose-100/75"
                          : "odd:bg-white even:bg-slate-50/50"
                      }`}
                    >
                      {/* 1) 일자 인라인 수정 (YYYY.MM.DD 점 표기 통일) */}
                      <td className="py-1.5 px-3 whitespace-nowrap">
                        {editingDateId === ex.id ? (
                          <input
                            autoFocus
                            type="date"
                            value={ex.date}
                            onBlur={() => setEditingDateId(null)}
                            onChange={(e) => {
                              saveInlineDate(ex, e.target.value);
                            }}
                            className="rounded-lg border border-rose-400 bg-white px-1.5 py-1 text-xs font-semibold tabular-nums text-slate-800 focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingDateId(ex.id)}
                            title="클릭하여 지출 일자 수정"
                            className="rounded-lg px-2 py-1 -mx-2 hover:bg-slate-100 text-xs font-bold tabular-nums text-slate-700 transition-colors"
                          >
                            {formatDotDate(ex.date)}
                          </button>
                        )}
                      </td>

                      {/* 2) 분류 인라인 드롭다운 */}
                      <td className="py-1.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="지출 분류 변경"
                            value={ex.categoryId}
                            onChange={(e) => {
                              const nextCat = settings.expenseCategories.find(
                                (c) => c.id === e.target.value
                              );
                              if (!nextCat) return;
                              updateExpense(ex.id, {
                                categoryId: nextCat.id,
                                groupName: nextCat.groupName,
                                categoryName: nextCat.name,
                                taxType: nextCat.taxType,
                              });
                              showToast(
                                `분류가 '${nextCat.groupName} > ${nextCat.name}'으로 변경되었습니다.`
                              );
                            }}
                            className="w-full h-7 rounded-lg border border-slate-300 bg-slate-50 px-2 py-0 text-xs font-bold text-slate-900 cursor-pointer focus:outline-none focus:border-slate-700"
                          >
                            {!activeExpenseCatIds.has(ex.categoryId) && (
                              <option value={ex.categoryId}>
                                {ex.groupName} &gt; {ex.categoryName} (숨김)
                              </option>
                            )}
                            {expenseGroups.map((grp) => (
                              <optgroup
                                key={grp.groupName}
                                label={grp.groupName}
                              >
                                {grp.items.map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {grp.groupName} &gt; {item.name}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          {ex.taxType !== "일반" && (
                            <span
                              className={`text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                ex.taxType === "과세"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-emerald-100 text-emerald-900"
                              }`}
                            >
                              {ex.taxType}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 3) 소항목 / 내용 인라인 수정 */}
                      <td className="py-1.5 px-3">
                        {isEditingMemo ? (
                          <input
                            autoFocus
                            type="text"
                            value={inlineText}
                            onChange={(e) => setInlineText(e.target.value)}
                            onBlur={() => saveInlineMemo(ex)}
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                !e.nativeEvent.isComposing
                              ) {
                                e.preventDefault();
                                saveInlineMemo(ex);
                              } else if (e.key === "Escape") {
                                setEditingCell(null);
                              }
                            }}
                            placeholder={`세부 내용 (비우면 ${ex.categoryName}만)`}
                            className="w-full rounded-lg border-2 border-rose-500 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => startInlineEdit(ex, "memo")}
                            title="클릭하여 소항목 추가·수정 (비우면 중분류 단독)"
                            className="w-full text-left rounded-lg px-1.5 py-0.5 -mx-1.5 hover:bg-rose-50/80 transition-colors flex flex-wrap items-center gap-1.5"
                          >
                            {getExpenseSubItem(ex) ? (
                              <span className="text-slate-800 font-medium">
                                {getExpenseSubItem(ex)}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                            {ex.reportHighlight && (
                              <span className="inline-flex items-center gap-0.5 text-[12px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                <Flag className="w-2.5 h-2.5" />
                                특이
                              </span>
                            )}
                          </button>
                        )}
                      </td>

                      {/* 4) 금액 인라인 수정 */}
                      <td className="py-1.5 px-3 text-right">
                        {isEditingAmount ? (
                          <div
                            onBlur={(e) => {
                              if (
                                !e.currentTarget.contains(
                                  e.relatedTarget as Node
                                )
                              ) {
                                saveInlineAmount(ex, inlineAmount);
                              }
                            }}
                          >
                            <KoreanAmountInput
                              autoFocus
                              value={inlineAmount}
                              onChange={setInlineAmount}
                              onEnter={(parsed) =>
                                saveInlineAmount(ex, parsed)
                              }
                              onEscape={() => {
                                inlineAmountCommittedRef.current = true;
                                setEditingCell(null);
                              }}
                              showHint={false}
                              ariaLabel="지출 금액 인라인 수정"
                              className="w-full rounded-lg border-2 border-rose-500 bg-white px-2 py-1 text-right font-extrabold text-sm text-slate-900"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startInlineEdit(ex, "amount")}
                            title="클릭하여 금액 바로 수정"
                            className="w-full text-right rounded-lg px-2 py-0.5 -mx-2 hover:bg-rose-50/80 transition-colors whitespace-nowrap"
                          >
                            <span className="tabular-nums font-bold text-[15px] text-rose-800">
                              {formatKRW(ex.amount)}
                            </span>
                          </button>
                        )}
                      </td>

                      {/* 5) 영수증 사진 & 더보기(안전 삭제 · 영수증 첨부 · 특이사항) */}
                      <td className="py-1 px-2.5 text-center">
                        <div className="inline-flex items-center gap-1">
                          {ex.receiptImageDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setZoomedReceipt({
                                  url: ex.receiptImageDataUrl!,
                                  title: `${ex.date} ${ex.categoryName}`,
                                })
                              }
                              title="영수증 사진 보기"
                              className="p-1 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100"
                            >
                              <ImageIcon className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingRecord(ex)}
                            title="영수증 첨부 · 특이사항 · 안전 삭제"
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-300 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>
            {/* 모바일은 카드, PC는 표 */}
            <span className="md:hidden">카드</span>
            <span className="hidden md:inline">표</span> 안의{" "}
            <strong>일자 · 분류 · 소항목/내용 · 금액</strong>을 클릭해
            바로 수정·자동 저장됩니다.
          </span>
          <span>영수증 사진 첨부 · 특이사항 · 삭제는 행 우측 ⋯ 버튼에서 처리</span>
        </div>
      </section>

      {/* 영수증 확대 모달 */}
      {zoomedReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setZoomedReceipt(null)}
        >
          <div
            className="bg-white rounded-2xl p-4 max-w-lg w-full space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                영수증 사진 · {zoomedReceipt.title}
              </h3>
              <button
                type="button"
                onClick={() => setZoomedReceipt(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomedReceipt.url}
              alt="영수증"
              className="w-full max-h-[70vh] object-contain rounded-xl border border-slate-300"
            />
          </div>
        </div>
      )}

      {/* Modals */}
      <ExpenseEditModal
        record={editingRecord}
        onClose={() => setEditingRecord(null)}
        onUpdated={() => showToast("지출 내역이 수정되었습니다.")}
        onDeleted={(reason) =>
          showToast(
            `지출 내역이 삭제 기록(휴지통)으로 이동되었습니다. (${reason})`
          )
        }
      />

      <ExpenseTrashModal
        isOpen={isTrashOpen}
        onClose={() => setIsTrashOpen(false)}
        onRestored={(title) =>
          showToast(`'${title}' 지출 내역이 복구되었습니다.`)
        }
      />

      <RecurringTemplatesModal
        isOpen={isTemplatesOpen}
        weekSunday={weekBounds.sundayISO}
        onClose={() => setIsTemplatesOpen(false)}
        onImported={(count) =>
          showToast(`고정 지출 ${count}건이 지출 내역에 일괄 등록되었습니다.`)
        }
      />
    </div>
  );
}
