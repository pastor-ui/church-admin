"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { ConfirmDialog } from "./ConfirmDialog";
import { MoveCategoryPopover } from "./MoveCategoryPopover";
import {
  HiddenSwitch,
  KeywordInput,
  MoveButtons,
  moveItem,
  parseKeywords,
} from "./FinanceItemControls";
import type { ExpenseCategoryItem, ExpenseTaxType } from "../types";
import { getBudgetYear } from "../year-budgets";

const EXPENSE_GROUP_TINTS = [
  {
    bar: "border-l-teal-500",
    header: "bg-teal-50/90",
    dot: "bg-teal-500",
    text: "text-teal-950",
    chip: "bg-white text-teal-800 border border-teal-200",
  },
  {
    bar: "border-l-sky-500",
    header: "bg-sky-50/90",
    dot: "bg-sky-500",
    text: "text-sky-950",
    chip: "bg-white text-sky-800 border border-sky-200",
  },
  {
    bar: "border-l-amber-500",
    header: "bg-amber-50/90",
    dot: "bg-amber-500",
    text: "text-amber-950",
    chip: "bg-white text-amber-800 border border-amber-200",
  },
  {
    bar: "border-l-rose-500",
    header: "bg-rose-50/90",
    dot: "bg-rose-500",
    text: "text-rose-950",
    chip: "bg-white text-rose-800 border border-rose-200",
  },
  {
    bar: "border-l-indigo-500",
    header: "bg-indigo-50/90",
    dot: "bg-indigo-500",
    text: "text-indigo-950",
    chip: "bg-white text-indigo-800 border border-indigo-200",
  },
  {
    bar: "border-l-emerald-500",
    header: "bg-emerald-50/90",
    dot: "bg-emerald-500",
    text: "text-emerald-950",
    chip: "bg-white text-emerald-800 border border-emerald-200",
  },
];

const compact = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** 재정 · 예산 설정 > 지출 항목 관리 (4-2.42, 4-2.43) — 대분류 접기/펼치기 · 검색 · 순서 변경 모드 · 분류 이동
 *  - 줄 왼쪽에 ▲▼ 자리(pl-8)를 항상 비워 두어, 순서 변경을 켜고 꺼도 목록이 움직이지 않음 */
export function ExpenseCategoryPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const {
    settings,
    expenses,
    addExpenseCategory,
    updateExpenseCategory,
    deleteExpenseCategory,
    reorderExpenseCategories,
    reorderExpenseGroups,
    renameExpenseGroup,
    renameExpenseCategory,
    moveExpenseCategory,
    deleteExpenseGroup,
  } = useChurchStore();

  // 펼친 대분류 (기본은 모두 접힘)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [query, setQuery] = useState("");
  const q = compact(query);

  // 소속 대분류 변경
  const [movingId, setMovingId] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState("");
  const [moveError, setMoveError] = useState<string | null>(null);
  const [confirmMove, setConfirmMove] = useState<{
    item: ExpenseCategoryItem;
    to: string;
  } | null>(null);

  // Hierarchical Expense Groups
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupFirstItem, setNewGroupFirstItem] = useState("");
  const [editingGroup, setEditingGroup] = useState<string | null>(null);
  const [editingGroupDraft, setEditingGroupDraft] = useState("");
  // 중분류 이름 수정 (그 자리 입력)
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editingSubDraft, setEditingSubDraft] = useState("");
  const [editingSubError, setEditingSubError] = useState<string | null>(null);

  // 순서 변경 모드: 켰을 때만 ▲▼ 표시 (평소에는 실수로 순서가 바뀌지 않게 숨김)
  const [ordering, setOrdering] = useState(false);
  /** 방금 옮긴 줄 (`group:이름` | `item:ID`) — 약 1.5초 강조 */
  const [moved, setMoved] = useState<{ key: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moved) return;
    const row = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>("[data-move-row]") ?? []
    ).find((el) => el.dataset.moveRow === moved.key);
    if (!row) return;
    row.scrollIntoView({ block: "nearest" });
    // 강조색 → 원래 배경색으로 (끝 색을 적지 않으면 그 줄의 원래 색으로 돌아감)
    const glow = { backgroundColor: "#fde68a", boxShadow: "inset 0 0 0 1px #fbbf24" };
    const animation = row.animate([glow, { ...glow, offset: 0.35 }, {}], {
      duration: 1500,
      easing: "ease-out",
    });
    return () => animation.cancel();
  }, [moved]);

  // 펼치기·접기: 누른 줄이 화면의 같은 자리에 남도록 스크롤을 맞춤
  //  - 접어서 페이지가 짧아지면 브라우저가 스크롤을 끌어올리므로, 모자란 높이만 아래 여백으로 채움
  const spacerRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<{ el: HTMLElement; top: number } | null>(null);
  const keepInPlace = (el: HTMLElement) => {
    anchorRef.current = { el, top: el.getBoundingClientRect().top };
  };
  /** 지금 스크롤 위치를 유지하는 데 필요한 아래 여백 높이 (최소 높이는 min-h-28) */
  const neededSpace = (spacer: HTMLElement) => {
    const root = document.documentElement;
    const contentHeight = root.scrollHeight - spacer.offsetHeight;
    return Math.max(0, Math.ceil(window.scrollY + root.clientHeight - contentHeight));
  };
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const spacer = spacerRef.current;
    anchorRef.current = null;
    if (!anchor || !spacer) return;
    spacer.style.height = `${document.documentElement.clientHeight}px`;
    window.scrollBy({
      top: anchor.el.getBoundingClientRect().top - anchor.top,
      behavior: "instant",
    });
    spacer.style.height = `${neededSpace(spacer)}px`;
  }, [openGroups]);
  useEffect(() => {
    // 위로 올라가면 늘려 둔 여백을 되돌림 (줄이기만 함)
    const onScroll = () => {
      const spacer = spacerRef.current;
      if (!spacer?.style.height) return;
      const needed = neededSpace(spacer);
      if (needed < parseFloat(spacer.style.height)) spacer.style.height = `${needed}px`;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Inline add sub-category per 대분류
  const [subItemDrafts, setSubItemDrafts] = useState<
    Record<string, { name: string; taxType: ExpenseTaxType; keywords: string }>
  >({});

  // 대분류별 묶음 (설정 순서)
  const expenseGroups = useMemo(() => {
    const map = new Map<string, ExpenseCategoryItem[]>();
    for (const item of settings.expenseCategories) {
      const list = map.get(item.groupName);
      if (list) list.push(item);
      else map.set(item.groupName, [item]);
    }
    return Array.from(map, ([groupName, items], index) => ({
      groupName,
      index,
      items,
      activeCount: items.filter((i) => !i.isHidden).length,
      hiddenCount: items.filter((i) => i.isHidden).length,
    }));
  }, [settings.expenseCategories]);

  // 검색: 항목명·키워드·대분류명 (띄어쓰기 무시). 숨김 항목도 찾아 줌
  const visibleGroups = useMemo(
    () =>
      expenseGroups
        .map((grp) => {
          const groupHit = q !== "" && compact(grp.groupName).includes(q);
          const visible = grp.items.filter((i) => {
            if (q === "") return showHidden || !i.isHidden;
            return (
              compact(i.name).includes(q) ||
              (i.autoKeywords ?? []).some((k) => compact(k).includes(q)) ||
              (groupHit && (showHidden || !i.isHidden))
            );
          });
          return { ...grp, visible };
        })
        .filter((grp) => q === "" || grp.visible.length > 0),
    [expenseGroups, q, showHidden]
  );
  const matchCount = visibleGroups.reduce((s, g) => s + g.visible.length, 0);
  const isOpen = (groupName: string) => q !== "" || openGroups.has(groupName);
  const allOpen = expenseGroups.every((g) => openGroups.has(g.groupName));
  const toggleGroup = (groupName: string, button: HTMLElement) => {
    keepInPlace(button.closest<HTMLElement>("[data-move-row]") ?? button);
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (!next.delete(groupName)) next.add(groupName);
      return next;
    });
  };
  const totalHidden = expenseGroups.reduce((s, g) => s + g.hiddenCount, 0);

  const handleAddNewGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    addExpenseCategory({
      groupName: newGroupName.trim(),
      name: newGroupFirstItem.trim() || `${newGroupName.trim()} 기본항목`,
      taxType: "일반",
      annualBudget: 0,
      autoKeywords: [],
    });
    setNewGroupName("");
    setNewGroupFirstItem("");
    onNotice("새 지출 대분류가 추가되었습니다.");
  };

  const handleAddSubItem = (groupName: string) => {
    const draft = subItemDrafts[groupName];
    if (!draft?.name.trim()) return;
    const keywords = parseKeywords(draft.keywords);
    addExpenseCategory({
      groupName,
      name: draft.name.trim(),
      taxType: draft.taxType || "일반",
      annualBudget: 0,
      autoKeywords: keywords,
    });
    setSubItemDrafts((prev) => ({
      ...prev,
      [groupName]: { name: "", taxType: "일반", keywords: "" },
    }));
  };

  const expenseRecordCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) map.set(e.categoryId, (map.get(e.categoryId) ?? 0) + 1);
    return map;
  }, [expenses]);

  // 연도별 예산(현재 예산 연도 annualBudget + 보관된 연도별 예산)이 한 번이라도 설정된 지출 항목
  const expenseIdsWithBudget = useMemo(() => {
    const ids = new Set<string>();
    for (const c of settings.expenseCategories) {
      if ((c.annualBudget ?? 0) > 0) ids.add(c.id);
    }
    for (const snap of Object.values(settings.budgetsByYear ?? {})) {
      for (const [id, amt] of Object.entries(snap?.expense ?? {})) {
        if ((amt ?? 0) > 0) ids.add(id);
      }
    }
    return ids;
  }, [settings.expenseCategories, settings.budgetsByYear]);
  /** 지출 기록이 있거나 예산이 설정된 항목 → 삭제 버튼 없음 (숨김 스위치로 관리) */
  const isExpenseCatInUse = (id: string) =>
    (expenseRecordCount.get(id) ?? 0) > 0 || expenseIdsWithBudget.has(id);

  const startRenameSub = (id: string, name: string) => {
    setEditingSubId(id);
    setEditingSubDraft(name);
    setEditingSubError(null);
  };
  const cancelRenameSub = () => {
    setEditingSubId(null);
    setEditingSubDraft("");
    setEditingSubError(null);
  };
  const saveRenameSub = (id: string) => {
    const result = renameExpenseCategory(id, editingSubDraft);
    if (!result.ok) {
      setEditingSubError(result.reason);
      return;
    }
    cancelRenameSub();
    const total = result.updated + result.lockedKept;
    onNotice(
      total > 0
        ? `항목 이름을 바꿨습니다. 지출 기록 ${total}건과 모든 연도 예산에 새 이름으로 나옵니다.`
        : "항목 이름을 수정했습니다."
    );
  };

  const moveGroup = (from: number, to: number) => {
    const next = moveItem(expenseGroups.map((g) => g.groupName), from, to);
    if (!next) return;
    reorderExpenseGroups(next);
    setMoved({ key: `group:${expenseGroups[from].groupName}` });
  };
  const moveSub = (items: { id: string }[], from: number, to: number) => {
    const next = moveItem(items.map((i) => i.id), from, to);
    if (!next) return;
    reorderExpenseCategories(next);
    setMoved({ key: `item:${items[from].id}` });
  };

  const saveRenameGroup = (oldName: string) => {
    const next = editingGroupDraft.trim();
    if (!next) return;
    if (next !== oldName && expenseGroups.some((g) => g.groupName === next)) {
      window.alert(`'${next}' 대분류가 이미 있습니다. 다른 이름을 입력해 주세요.`);
      return;
    }
    renameExpenseGroup(oldName, next);
    // 이름이 바뀌어도 펼친 상태 유지
    setOpenGroups((prev) => {
      if (!prev.has(oldName)) return prev;
      const opened = new Set(prev);
      opened.delete(oldName);
      opened.add(next);
      return opened;
    });
    setEditingGroup(null);
  };

  // 확인 문구의 예산 연도 범위: 보관된 연도 ~ 다음 편성 연도
  const budgetYearRange = useMemo(() => {
    const years = [
      ...Object.keys(settings.budgetsByYear ?? {}).map(Number),
      getBudgetYear(settings),
      new Date().getFullYear() + 1,
    ].filter(Number.isFinite);
    return `(${Math.min(...years)}~${Math.max(...years)})`;
  }, [settings]);

  const startMove = (item: ExpenseCategoryItem) => {
    setMovingId(item.id);
    setMoveTarget("");
    setMoveError(null);
  };
  const cancelMove = useCallback(() => {
    setMovingId(null);
    setMoveTarget("");
    setMoveError(null);
  }, []);
  const requestMove = (item: ExpenseCategoryItem) => {
    if (!moveTarget) return;
    const dup = settings.expenseCategories.find(
      (c) => c.groupName === moveTarget && compact(c.name) === compact(item.name)
    );
    if (dup) {
      setMoveError(
        `'${moveTarget}' 대분류에 '${dup.name}' 항목이 이미 있어${
          dup.isHidden ? "(숨김)" : ""
        } 옮길 수 없습니다. 둘 중 하나의 이름을 먼저 바꿔 주세요.`
      );
      return;
    }
    setConfirmMove({ item, to: moveTarget });
  };
  const runMove = () => {
    if (!confirmMove) return;
    const { item, to } = confirmMove;
    setConfirmMove(null);
    const result = moveExpenseCategory(item.id, to);
    if (!result.ok) {
      setMoveError(result.reason);
      return;
    }
    cancelMove();
    setOpenGroups((prev) => new Set(prev).add(to));
    onNotice(
      `'${item.name}' 항목을 '${to}' 대분류 맨 아래로 옮겼습니다. 지출 기록 ${
        result.updated + result.lockedKept
      }건과 모든 연도 예산이 함께 옮겨졌습니다.`
    );
  };

  return (
    <>
      {/* 2. 지출 대분류 > 중분류 + 자동분류 키워드 계층형 관리 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                지출 항목 관리
              </h2>
              <p className="text-xs text-slate-500">
                지출 입력 시 내용을 먼저 치면 아래 등록된 키워드로 대분류·중분류가
                자동 선택됩니다 · 여기서 정한 순서가 예산 편성·지출 입력·통계·보고서에
                그대로 쓰입니다 · <strong>숨김</strong> 항목은 지출 입력·자동분류·차기 예산에서
                빠지고, 예산이나 금액이 있는 해의 보고서에는 원래 자리에 나옵니다
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="지출 항목 검색"
              placeholder="항목명 · 키워드 검색 (예: 전기, 애경사)"
              className="w-full h-10 rounded-xl border border-slate-300 bg-white pl-9 pr-9 text-sm [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="검색어 지우기"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <label className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showHidden}
              onChange={(e) => setShowHidden(e.target.checked)}
              className="rounded border-slate-300 accent-teal-700"
            />
            숨김 항목 표시{totalHidden > 0 ? ` (${totalHidden})` : ""}
          </label>
          <button
            type="button"
            onClick={(e) => {
              keepInPlace(e.currentTarget);
              setOpenGroups(
                allOpen ? new Set() : new Set(expenseGroups.map((g) => g.groupName))
              );
            }}
            disabled={q !== ""}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold disabled:opacity-45"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${allOpen ? "rotate-180" : ""}`} />
            {allOpen ? "모두 접기" : "모두 펼치기"}
          </button>
          <button
            type="button"
            aria-pressed={ordering}
            onClick={() => setOrdering((v) => !v)}
            disabled={q !== "" && !ordering}
            title={
              ordering
                ? q !== ""
                  ? "검색 중에는 순서를 바꿀 수 없습니다 · 누르면 순서 변경을 마칩니다"
                  : "왼쪽 ▲▼를 누르면 바로 저장됩니다 · 누르면 순서 변경을 마칩니다"
                : q !== ""
                ? "검색어를 지우면 순서를 바꿀 수 있습니다"
                : "대분류와 중분류의 순서를 바꿉니다"
            }
            className={`inline-flex items-center justify-center gap-1.5 min-w-[136px] h-10 px-3.5 rounded-xl text-xs font-semibold disabled:opacity-45 ${
              ordering
                ? "bg-teal-700 text-white hover:bg-teal-800"
                : "bg-slate-100 hover:bg-slate-200 text-slate-700"
            }`}
          >
            {ordering ? <Check className="w-4 h-4" /> : <ArrowUpDown className="w-4 h-4" />}
            {ordering ? "순서 변경 완료" : "순서 변경"}
          </button>
        </div>
        {q !== "" && (
          <p className="text-xs font-semibold text-slate-500" role="status">
            {matchCount > 0
              ? `검색 결과 ${matchCount}개 항목 (숨김 포함)`
              : "맞는 항목이 없습니다. 다른 낱말로 찾아 보세요."}
          </p>
        )}

        {/* 대분류 카드 목록 */}
        <div ref={listRef} className="space-y-3">
          {visibleGroups.map((grp) => {
            const groupIdx = grp.index;
            const open = isOpen(grp.groupName);
            const showArrows = ordering && q === "";
            const isRenaming = editingGroup === grp.groupName;
            const tint = EXPENSE_GROUP_TINTS[groupIdx % EXPENSE_GROUP_TINTS.length];
            const draft = subItemDrafts[grp.groupName] ?? {
              name: "",
              taxType: "일반" as ExpenseTaxType,
              keywords: "",
            };

            return (
              <div
                key={grp.groupName}
                className={`rounded-2xl border border-slate-300 border-l-4 ${tint.bar} bg-white shadow-sm`}
              >
                {/* 대분류 헤더 (컨러 틴트 배경 분리) */}
                <div data-move-row={`group:${grp.groupName}`} className={`relative pl-8 pr-4 py-2.5 rounded-tl-xl rounded-tr-[15px] ${tint.header} ${
                    open ? "border-b border-slate-300" : "rounded-bl-xl rounded-br-[15px]"
                  } flex flex-wrap items-center justify-between gap-2`}>
                  {showArrows && (
                    <MoveButtons
                      stacked
                      label={`${grp.groupName} 대분류`}
                      index={groupIdx}
                      count={expenseGroups.length}
                      onMove={(to) => moveGroup(groupIdx, to)}
                    />
                  )}
                  {isRenaming ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="text"
                        value={editingGroupDraft}
                        autoFocus
                        aria-label={`${grp.groupName} 새 대분류명`}
                        onChange={(e) => setEditingGroupDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 무시
                          if (e.key === "Enter") {
                            e.preventDefault();
                            saveRenameGroup(grp.groupName);
                          } else if (e.key === "Escape") {
                            setEditingGroup(null);
                          }
                        }}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => saveRenameGroup(grp.groupName)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        저장
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingGroup(null)}
                        className="px-2 py-1 text-xs text-slate-500"
                      >
                        취소
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => toggleGroup(grp.groupName, e.currentTarget)}
                      disabled={q !== ""}
                      aria-expanded={open}
                      className="flex flex-1 items-center gap-2 min-w-0 py-1 text-left"
                    >
                      <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${tint.dot}`} />
                      <span className={`text-base font-extrabold ${tint.text}`}>
                        {grp.groupName}
                      </span>
                      <span className={`text-[13px] font-semibold px-2 py-0.5 rounded-full ${tint.chip}`}>
                        사용 {grp.activeCount}개
                        {grp.hiddenCount > 0 ? ` · 숨김 ${grp.hiddenCount}개` : ""}
                      </span>
                    </button>
                  )}

                  {!isRenaming && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroup(grp.groupName);
                          setEditingGroupDraft(grp.groupName);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        대분류명 수정
                      </button>
                      {/* 빈 대분류(소속 중분류 기록 0건 · 예산 없음)만 삭제 가능 — 쓰던 대분류는 각 중분류를 숨김으로 관리 */}
                      {expenseGroups.length > 1 &&
                        !grp.items.some((i) => isExpenseCatInUse(i.id)) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `'${grp.groupName}' 대분류와 하위 중분류(${grp.items.length}개)를 삭제할까요?`
                                )
                              ) {
                                deleteExpenseGroup(grp.groupName);
                              }
                            }}
                            title="빈 대분류 삭제"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      {q === "" && (
                        <button
                          type="button"
                          onClick={(e) => toggleGroup(grp.groupName, e.currentTarget)}
                          aria-expanded={open}
                          aria-label={`${grp.groupName} ${open ? "접기" : "펼치기"}`}
                          className="inline-flex items-center justify-center gap-1 min-w-[76px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-50"
                        >
                          {open ? "접기" : "펼치기"}
                          <span aria-hidden>{open ? "▴" : "▾"}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* 하위 중분류 항목 + 자동분류 키워드 (행 구분선 + 배경 대비) */}
                {open && (
                <div className="divide-y divide-slate-200 [&>:last-child]:rounded-bl-xl [&>:last-child]:rounded-br-[15px]">
                  {grp.visible.map((item, visibleIdx) => {
                    // 숨겨 둔 항목을 건너뛰고, 화면에 보이는 앞·뒤 항목 자리로 이동
                    const itemIdx = grp.items.indexOf(item);
                    const moveTo = (toVisible: number) =>
                      moveSub(grp.items, itemIdx, grp.items.indexOf(grp.visible[toVisible]));
                    return (
                    <div
                      key={item.id}
                      data-move-row={`item:${item.id}`}
                      className={`relative pl-8 pr-4 py-2.5 space-y-2 transition-colors ${
                        item.isHidden
                          ? "bg-slate-100/80"
                          : "odd:bg-white even:bg-slate-50/80 hover:bg-slate-100/60"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {showArrows && (
                          <MoveButtons
                            stacked
                            label={item.name}
                            index={visibleIdx}
                            count={grp.visible.length}
                            onMove={moveTo}
                          />
                        )}
                        {editingSubId === item.id ? (
                          <div className="flex-1 min-w-[240px] space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-slate-300 text-sm">└</span>
                              <input
                                type="text"
                                value={editingSubDraft}
                                autoFocus
                                onChange={(e) => {
                                  setEditingSubDraft(e.target.value);
                                  setEditingSubError(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 무시
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    saveRenameSub(item.id);
                                  } else if (e.key === "Escape") {
                                    cancelRenameSub();
                                  }
                                }}
                                aria-label={`${item.name} 새 이름`}
                                className="w-48 max-w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold"
                              />
                              <button
                                type="button"
                                onClick={() => saveRenameSub(item.id)}
                                disabled={!editingSubDraft.trim()}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs font-semibold disabled:bg-slate-200 disabled:text-slate-400"
                              >
                                <Check className="w-3.5 h-3.5" />
                                저장
                              </button>
                              <button
                                type="button"
                                onClick={cancelRenameSub}
                                className="px-2 py-1 text-xs text-slate-500"
                              >
                                취소
                              </button>
                            </div>
                            <p className="pl-5 text-[11.5px] leading-snug text-slate-500">
                              표기 다듬기 용도입니다. 기존 지출 기록·예산의 항목명도 함께 바뀝니다(새 성격의 항목은 기존 항목을 숨김 처리 후 추가하세요)
                            </p>
                            {editingSubError && (
                              <p className="pl-5 text-[11.5px] font-semibold text-rose-600">
                                {editingSubError}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span
                            className={`flex-1 text-sm font-bold flex items-center gap-2 ${
                              item.isHidden ? "text-slate-400" : "text-slate-800"
                            }`}
                          >
                            <span className={item.isHidden ? "line-through decoration-slate-300" : ""}>
                              {item.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => startRenameSub(item.id, item.name)}
                              title="중분류 이름 수정"
                              aria-label={`${item.name} 이름 수정`}
                              className="p-1 -ml-1 rounded-md text-slate-400 hover:text-teal-700 hover:bg-teal-50"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {(expenseRecordCount.get(item.id) ?? 0) > 0 && (
                              <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                기록 {expenseRecordCount.get(item.id)}건
                              </span>
                            )}
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <HiddenSwitch
                            hidden={Boolean(item.isHidden)}
                            onToggle={() => {
                              updateExpenseCategory(item.id, {
                                isHidden: item.isHidden ? undefined : true,
                              });
                              if (!item.isHidden && !showHidden) {
                                onNotice(
                                  `'${item.name}' 항목을 숨겼습니다. '숨김 항목 표시'를 켜면 다시 볼 수 있습니다.`
                                );
                              }
                            }}
                          />
                          {expenseGroups.length > 1 && (
                            <MoveCategoryPopover
                              itemName={item.name}
                              currentGroup={grp.groupName}
                              targetGroups={expenseGroups
                                .map((g) => g.groupName)
                                .filter((name) => name !== grp.groupName)}
                              open={movingId === item.id}
                              target={moveTarget}
                              error={moveError}
                              paused={confirmMove !== null}
                              onOpen={() => startMove(item)}
                              onClose={cancelMove}
                              onTargetChange={(name) => {
                                setMoveTarget(name);
                                setMoveError(null);
                              }}
                              onSubmit={() => requestMove(item)}
                            />
                          )}
                          <select
                            value={item.taxType}
                            onChange={(e) =>
                              updateExpenseCategory(item.id, {
                                taxType: e.target.value as ExpenseTaxType,
                              })
                            }
                            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                          >
                            <option value="일반">세무: 일반</option>
                            <option value="과세">목회자 사례비(과세)</option>
                            <option value="비과세">목회활동비(비과세)</option>
                          </select>
                          {/* 기록 0건 · 예산 없는 빈 항목만 삭제 가능 (쓰던 항목은 숨김으로 관리) */}
                          {!isExpenseCatInUse(item.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`'${item.name}' 항목을 삭제할까요?`)) {
                                  deleteExpenseCategory(item.id);
                                }
                              }}
                              title="빈 항목 삭제"
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-slate-400 shrink-0">
                          자동분류 키워드:
                        </span>
                        <KeywordInput
                          keywords={item.autoKeywords ?? []}
                          onSave={(autoKeywords) =>
                            updateExpenseCategory(item.id, { autoKeywords })
                          }
                          ariaLabel={`${item.name} 자동분류 키워드`}
                          disabled={Boolean(item.isHidden)}
                          placeholder={
                            item.isHidden
                              ? "숨김 항목은 자동분류 추천에서 제외됩니다"
                              : "쉼표로 구분 (예: 전기세, 가스비, 수도요금, 월세)"
                          }
                          className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-slate-50/70 focus:bg-white px-2.5 py-1 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                        />
                      </div>
                    </div>
                    );
                  })}

                  {q === "" && !showHidden && grp.hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowHidden(true)}
                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-500 hover:bg-slate-50"
                    >
                      숨김 항목 {grp.hiddenCount}개 보기
                    </button>
                  )}

                  {/* 이 대분류에 새 중분류 추가 */}
                  {q === "" && (
                  <div className="flex flex-wrap gap-2 px-4 py-3 bg-slate-100/70">
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setSubItemDrafts((prev) => ({
                          ...prev,
                          [grp.groupName]: { ...draft, name: e.target.value },
                        }))
                      }
                      placeholder={`'${grp.groupName}' 새 중분류 항목명`}
                      className="w-44 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={draft.keywords}
                      onChange={(e) =>
                        setSubItemDrafts((prev) => ({
                          ...prev,
                          [grp.groupName]: {
                            ...draft,
                            keywords: e.target.value,
                          },
                        }))
                      }
                      placeholder="자동분류 키워드 (쉼표 구분)"
                      className="flex-1 min-w-[160px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <select
                      value={draft.taxType}
                      onChange={(e) =>
                        setSubItemDrafts((prev) => ({
                          ...prev,
                          [grp.groupName]: {
                            ...draft,
                            taxType: e.target.value as ExpenseTaxType,
                          },
                        }))
                      }
                      className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="일반">일반</option>
                      <option value="과세">사례비(과세)</option>
                      <option value="비과세">목회활동비(비과세)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleAddSubItem(grp.groupName)}
                      disabled={!draft.name.trim()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      중분류 추가
                    </button>
                  </div>
                  )}
                </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 새 대분류 추가 */}
        <form
          onSubmit={handleAddNewGroup}
          className="rounded-xl bg-slate-50 border border-slate-300 p-3.5 flex flex-wrap gap-2"
        >
          <input
            type="text"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="새 대분류명 (예: 행정·비품)"
            className="w-44 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
          />
          <input
            type="text"
            value={newGroupFirstItem}
            onChange={(e) => setNewGroupFirstItem(e.target.value)}
            placeholder="첫 번째 중분류 항목명 (예: 사무용품·복사지)"
            className="flex-1 min-w-[180px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
          />
          <button
            type="submit"
            disabled={!newGroupName.trim()}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Plus className="w-4 h-4" />
            대분류 추가
          </button>
        </form>
      </section>
      <div ref={spacerRef} aria-hidden className="min-h-28" />

      {confirmMove && (
        <ConfirmDialog
          title="소속 대분류 변경"
          confirmLabel="이동"
          onConfirm={runMove}
          onCancel={() => setConfirmMove(null)}
        >
          <p>
            &apos;[{confirmMove.item.groupName}] {confirmMove.item.name}&apos;을(를) &apos;[
            {confirmMove.to}]&apos; 대분류로 이동합니다. 기존 지출 기록{" "}
            <strong className="tabular-nums">
              {(expenseRecordCount.get(confirmMove.item.id) ?? 0).toLocaleString("ko-KR")}건
            </strong>
            과 연도별 예산{budgetYearRange}도 함께 &apos;[{confirmMove.to}]&apos;로 이동되며 총
            지출·총 잔액은 변하지 않습니다. 계속할까요?
          </p>
          {expenseGroups.find((g) => g.groupName === confirmMove.item.groupName)?.items
            .length === 1 && (
            <p className="mt-2 font-semibold text-amber-800">
              &apos;{confirmMove.item.groupName}&apos;의 마지막 항목이라, 옮기면 이 대분류는 목록에서
              사라집니다.
            </p>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}
