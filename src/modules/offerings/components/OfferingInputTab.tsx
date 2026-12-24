"use client";

import { DatePickButton } from "@/components/DatePickButton";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Copy,
  Check,
  FileSpreadsheet,
  Sparkles,
  Search,
  MoreHorizontal,
  ArchiveRestore,
  Users,
  Flag,
  BookUser,
  X,
  CheckCircle2,
  Circle,
  ChevronUp,
  ArrowLeftRight,
} from "lucide-react";
import {
  formatDotDate,
  formatKRW,
  formatShortDate,
  getDefaultBankAccountId,
  getOfferingCategoryKind,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import { churchSundaysFromDates, defaultChurchSunday } from "@/lib/church-week";
import { DateBadgePicker } from "@/components/DateBadgePicker";
import { setFinanceActiveMonth } from "@/modules/finance/active-month";
import {
  UI_DATE_SHORTCUT_BTN_COMPACT,
  UI_TOOLBAR_BTN_COMPACT,
  UI_TABLE_CTRL_INPUT,
  UI_TABLE_CTRL_SELECT,
  UI_TABLE_SEGMENT_GROUP,
  UI_TABLE_SEGMENT_ITEM,
  UI_TOOLBAR_ICON,
} from "@/lib/ui-tokens";
import { matchKoreanSearch } from "@/lib/korean-search";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import type { DonorType, OfferingMethod, OfferingRecord } from "../types";
import type { OfferingCategoryItem } from "@/modules/settings/types";
import {
  getSeasonalSiblingsForDate,
  inferOfferingInputMode,
  pickSeasonalForDate,
} from "@/modules/settings/account-structure";
import { BankCsvImportModal } from "./BankCsvImportModal";
import { ExternalDonorsTab } from "./ExternalDonorsTab";
import { OfferingEditModal } from "./OfferingEditModal";
import { OfferingCategoryCombo } from "./OfferingCategoryCombo";
import { OfferingTrashModal } from "./OfferingTrashModal";
import {
  OfferingSummaryListModal,
  type OfferingSummaryListRow,
} from "./OfferingSummaryListModal";
import {
  getCoupleLabel,
  isCoupleDefaultOfferingCategory,
  resolveJointMembers,
} from "../joint-donor";
import { getOfferingDonorLabel } from "../donor-label";
import { formatMemberRole } from "@/modules/members/roles";

interface UnifiedDonorCandidate {
  key: string;
  donorType: DonorType;
  id?: string;
  name: string;
  sub: string;
}

type IncomeInputMode = "offering" | "misc";
type InlineEditField = "donor" | "amount" | "memo";

const FALLBACK_PASTEL_STYLES = [
  {
    rowBg: "bg-cyan-50/45 hover:bg-cyan-50/80",
    selectCls: "bg-cyan-50 border-cyan-300 text-cyan-950",
    pillIdle: "bg-cyan-50/80 text-cyan-900 border-cyan-200 hover:bg-cyan-100/80",
    pillActive: "bg-cyan-700 text-white border-cyan-700 shadow-xs",
    pillBadgeIdle: "bg-cyan-200/80 text-cyan-900",
    dotCls: "bg-cyan-400",
  },
  {
    rowBg: "bg-lime-50/45 hover:bg-lime-50/80",
    selectCls: "bg-lime-50 border-lime-300 text-lime-950",
    pillIdle: "bg-lime-50/80 text-lime-900 border-lime-200 hover:bg-lime-100/80",
    pillActive: "bg-lime-700 text-white border-lime-700 shadow-xs",
    pillBadgeIdle: "bg-lime-200/80 text-lime-900",
    dotCls: "bg-lime-500",
  },
  {
    rowBg: "bg-rose-50/45 hover:bg-rose-50/80",
    selectCls: "bg-rose-50 border-rose-300 text-rose-950",
    pillIdle: "bg-rose-50/80 text-rose-900 border-rose-200 hover:bg-rose-100/80",
    pillActive: "bg-rose-700 text-white border-rose-700 shadow-xs",
    pillBadgeIdle: "bg-rose-200/80 text-rose-900",
    dotCls: "bg-rose-400",
  },
  {
    rowBg: "bg-fuchsia-50/40 hover:bg-fuchsia-50/75",
    selectCls: "bg-fuchsia-50 border-fuchsia-300 text-fuchsia-950",
    pillIdle:
      "bg-fuchsia-50/80 text-fuchsia-900 border-fuchsia-200 hover:bg-fuchsia-100/80",
    pillActive: "bg-fuchsia-700 text-white border-fuchsia-700 shadow-xs",
    pillBadgeIdle: "bg-fuchsia-200/80 text-fuchsia-900",
    dotCls: "bg-fuchsia-400",
  },
];

function getOfferingPastelStyle(
  categoryName: string,
  kind: ReturnType<typeof getOfferingCategoryKind>
) {
  if (kind === "non_donation") {
    return {
      rowBg: "bg-slate-100/55 hover:bg-slate-100/85",
      selectCls: "bg-slate-100 border-slate-300 text-slate-700",
      pillIdle:
        "bg-slate-100/90 text-slate-800 border-slate-300 hover:bg-slate-200/80",
      pillActive: "bg-slate-800 text-white border-slate-800 shadow-xs",
      pillBadgeIdle: "bg-slate-200 text-slate-800",
      dotCls: "bg-slate-400",
    };
  }
  const n = (categoryName || "").replace(/\s+/g, "");
  if (n.includes("십일조")) {
    return {
      rowBg: "bg-emerald-50/45 hover:bg-emerald-50/80",
      selectCls: "bg-emerald-50 border-emerald-300 text-emerald-950",
      pillIdle:
        "bg-emerald-50/85 text-emerald-900 border-emerald-200 hover:bg-emerald-100/80",
      pillActive: "bg-emerald-700 text-white border-emerald-700 shadow-xs",
      pillBadgeIdle: "bg-emerald-200/80 text-emerald-900",
      dotCls: "bg-emerald-400",
    };
  }
  if (
    n.includes("절기") ||
    n.includes("부활") ||
    n.includes("추수") ||
    n.includes("성탄") ||
    n.includes("맥추")
  ) {
    return {
      rowBg: "bg-violet-50/45 hover:bg-violet-50/80",
      selectCls: "bg-violet-50 border-violet-300 text-violet-950",
      pillIdle:
        "bg-violet-50/85 text-violet-900 border-violet-200 hover:bg-violet-100/80",
      pillActive: "bg-violet-700 text-white border-violet-700 shadow-xs",
      pillBadgeIdle: "bg-violet-200/80 text-violet-900",
      dotCls: "bg-violet-400",
    };
  }
  if (n.includes("건축")) {
    return {
      rowBg: "bg-sky-50/45 hover:bg-sky-50/80",
      selectCls: "bg-sky-50 border-sky-300 text-sky-950",
      pillIdle: "bg-sky-50/85 text-sky-900 border-sky-200 hover:bg-sky-100/80",
      pillActive: "bg-sky-700 text-white border-sky-700 shadow-xs",
      pillBadgeIdle: "bg-sky-200/80 text-sky-900",
      dotCls: "bg-sky-400",
    };
  }
  if (kind === "sacred_item" || n.includes("성물")) {
    return {
      rowBg: "bg-amber-50/45 hover:bg-amber-50/80",
      selectCls: "bg-amber-50 border-amber-300 text-amber-950",
      pillIdle:
        "bg-amber-50/85 text-amber-900 border-amber-200 hover:bg-amber-100/80",
      pillActive: "bg-amber-600 text-white border-amber-600 shadow-xs",
      pillBadgeIdle: "bg-amber-200/80 text-amber-900",
      dotCls: "bg-amber-400",
    };
  }
  if (n.includes("주일") || n.includes("주정")) {
    return {
      rowBg: "bg-blue-50/45 hover:bg-blue-50/80",
      selectCls: "bg-blue-50 border-blue-300 text-blue-950",
      pillIdle:
        "bg-blue-50/85 text-blue-900 border-blue-200 hover:bg-blue-100/80",
      pillActive: "bg-blue-700 text-white border-blue-700 shadow-xs",
      pillBadgeIdle: "bg-blue-200/80 text-blue-900",
      dotCls: "bg-blue-400",
    };
  }
  if (n.includes("감사")) {
    return {
      rowBg: "bg-orange-50/45 hover:bg-orange-50/80",
      selectCls: "bg-orange-50 border-orange-300 text-orange-950",
      pillIdle:
        "bg-orange-50/85 text-orange-900 border-orange-200 hover:bg-orange-100/80",
      pillActive: "bg-orange-600 text-white border-orange-600 shadow-xs",
      pillBadgeIdle: "bg-orange-200/80 text-orange-900",
      dotCls: "bg-orange-400",
    };
  }
  if (n.includes("선교") || n.includes("구제") || n.includes("장학")) {
    return {
      rowBg: "bg-indigo-50/40 hover:bg-indigo-50/75",
      selectCls: "bg-indigo-50 border-indigo-300 text-indigo-950",
      pillIdle:
        "bg-indigo-50/85 text-indigo-900 border-indigo-200 hover:bg-indigo-100/80",
      pillActive: "bg-indigo-700 text-white border-indigo-700 shadow-xs",
      pillBadgeIdle: "bg-indigo-200/80 text-indigo-900",
      dotCls: "bg-indigo-400",
    };
  }
  let hash = 0;
  for (let i = 0; i < n.length; i += 1) {
    hash = (hash * 31 + n.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PASTEL_STYLES[hash % FALLBACK_PASTEL_STYLES.length];
}

/** 위쪽 헌금 종류 버튼 미선택 상태 — 무채색 통일 */
const OFFERING_PILL_IDLE =
  "bg-white border-slate-200 text-slate-700 hover:bg-slate-50";

export function OfferingInputTab({
  initialDate,
}: {
  /** 재정 관리 메인 주간 요약 모달에서 넘어온 기준 주일 (`?date=YYYY-MM-DD`) */
  initialDate?: string;
} = {}) {
  const {
    members,
    cellGroups,
    externalDonors,
    offerings,
    deletedOfferings,
    sundayMorningAttendance,
    settings,
    verifiedOfferingDates,
    addOffering,
    updateOffering,
    addExternalDonor,
    toggleOfferingDateVerified,
    guardFinanceDates,
    updateSettings,
  } = useChurchStore();

  // 최근 주일 단축 버튼 (월요일~주일 주간의 주일, 최신순) — 맨 앞 = 오늘 이하 가장 최근 주일(기본 선택)
  //  수입은 주일 날짜로 입력하므로 입력 날짜는 그대로 정확한 날짜를 씀 (다른 날짜는 날짜 선택으로)
  const recentSundayDates = useMemo(() => {
    const today = getTodayISO();
    const base = defaultChurchSunday(today);
    const dates: string[] = [];
    for (const s of sundayMorningAttendance) dates.push(s.date);
    for (const o of offerings) dates.push(o.date);
    return churchSundaysFromDates(dates, today).filter((d) => d <= base);
  }, [sundayMorningAttendance, offerings]);

  const [date, setDate] = useState<string>(
    () => initialDate || defaultChurchSunday()
  );
  useEffect(() => {
    if (initialDate) setDate(initialDate);
  }, [initialDate]);

  // 재정 관리 헤더의 월 잠금 버튼이 선택한 주일의 달을 따라가도록 공유
  useEffect(() => {
    setFinanceActiveMonth(date.slice(0, 7));
  }, [date]);

  // [헌금 입력 | 기타 수입 입력] 모드 스위치
  const [inputMode, setInputMode] = useState<IncomeInputMode>("offering");

  // 확정 수입 계정 구조: 노출 방식별 분류 (숨김 항목은 입력 화면에서 제외)
  const categoryGroups = useMemo(() => {
    const lumpSum: OfferingCategoryItem[] = [];
    const regular: OfferingCategoryItem[] = [];
    const seasonal: OfferingCategoryItem[] = [];
    const more: OfferingCategoryItem[] = [];
    const misc: OfferingCategoryItem[] = [];
    for (const c of settings.offeringCategories) {
      if (c.isHidden) continue;
      const mode = inferOfferingInputMode(c, getOfferingCategoryKind(c));
      if (mode === "lump_sum") lumpSum.push(c);
      else if (mode === "seasonal") seasonal.push(c);
      else if (mode === "more") more.push(c);
      else if (mode === "non_offering") misc.push(c);
      else regular.push(c);
    }
    return { lumpSum, regular, seasonal, more, misc };
  }, [settings.offeringCategories]);

  const lumpSumCategories = categoryGroups.lumpSum;
  const regularCategories = categoryGroups.regular;
  const seasonalCategories = categoryGroups.seasonal;
  const moreCategories = categoryGroups.more;

  // 개인별 헌금 입력 대상 (상시 + 절기 + 특별) — 표 항목순 정렬도 이 순서를 따름
  const offeringCategoriesOnly = useMemo(
    () => [
      ...categoryGroups.regular,
      ...categoryGroups.seasonal,
      ...categoryGroups.more,
    ],
    [categoryGroups]
  );

  const miscCategoriesOnly = categoryGroups.misc;

  // 상단 총액 1건 전용(주정헌금·교회학교) 입력값
  const [lumpAmounts, setLumpAmounts] = useState<Record<string, number>>({});
  const lumpRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // 절기 변경 선택(같은 달 안에서만 유지) + 특별헌금 펼침
  const [seasonalOverride, setSeasonalOverride] = useState<{
    month: string;
    id: string;
  } | null>(null);
  const [showMoreOfferings, setShowMoreOfferings] = useState(false);

  const [selectedOfferingCatId, setSelectedOfferingCatId] = useState<string>(
    offeringCategoriesOnly[0]?.id ?? "off-tithe"
  );
  const [selectedMiscCatId, setSelectedMiscCatId] = useState<string>(
    miscCategoriesOnly[0]?.id ?? "off-interest"
  );

  const [defaultMethod, setDefaultMethod] = useState<OfferingMethod>("성전");
  const [miscMethod, setMiscMethod] = useState<OfferingMethod>("계좌");

  // 헌금 입력 상태
  const [nameInput, setNameInput] = useState("");
  const [selectedCandidate, setSelectedCandidate] =
    useState<UnifiedDonorCandidate | null>(null);
  const [bulletinName, setBulletinName] = useState("");
  const [amount, setAmount] = useState<number>(0);
  const [memoInput, setMemoInput] = useState("");
  const [showSuggest, setShowSuggest] = useState(false);
  const [suggestIdx, setSuggestIdx] = useState<number>(0);

  // 기타 수입 입력 상태
  const [miscSourceInput, setMiscSourceInput] = useState("");
  const [miscAmount, setMiscAmount] = useState<number>(0);
  const [miscMemoInput, setMiscMemoInput] = useState("");

  // 표 검색 / 필터 / 정렬 (기본: 위쪽 헌금 버튼 순서와 동일한 항목순)
  const [searchQuery, setSearchQuery] = useState("");
  const [tableFilterCatId, setTableFilterCatId] = useState<string>("all");
  const [tableSortMode, setTableSortMode] = useState<"category" | "latest">(
    "category"
  );
  const [methodFilter, setMethodFilter] = useState<"all" | OfferingMethod>(
    "all"
  );

  // 방금 추가한 행 하이라이트
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);

  // 인라인 셀 편집 상태 + 인라인 자동완성(↑/↓ 지원)
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: InlineEditField;
  } | null>(null);
  const [inlineText, setInlineText] = useState("");
  const [inlineAmount, setInlineAmount] = useState(0);
  const [inlineSuggestOpen, setInlineSuggestOpen] = useState(false);
  const [inlineSuggestIdx, setInlineSuggestIdx] = useState<number>(0);

  // Modals & UI feedback
  const [editingRecord, setEditingRecord] = useState<OfferingRecord | null>(
    null
  );
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [isCsvOpen, setIsCsvOpen] = useState(false);
  const [isExternalModalOpen, setIsExternalModalOpen] = useState(false);
  const [copiedBulletin, setCopiedBulletin] = useState(false);
  const [bulletinPreview, setBulletinPreview] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Refs for rapid keyboard Enter flow
  const nameRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const memoRef = useRef<HTMLInputElement>(null);

  const miscSourceRef = useRef<HTMLInputElement>(null);
  const miscAmountRef = useRef<HTMLInputElement>(null);
  const miscMemoRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // Ensure selected category IDs stay valid if settings categories change
  useEffect(() => {
    if (
      offeringCategoriesOnly.length > 0 &&
      !offeringCategoriesOnly.some((c) => c.id === selectedOfferingCatId)
    ) {
      setSelectedOfferingCatId(offeringCategoriesOnly[0].id);
    }
  }, [offeringCategoriesOnly, selectedOfferingCatId]);

  useEffect(() => {
    if (
      miscCategoriesOnly.length > 0 &&
      !miscCategoriesOnly.some((c) => c.id === selectedMiscCatId)
    ) {
      setSelectedMiscCatId(miscCategoriesOnly[0].id);
    }
  }, [miscCategoriesOnly, selectedMiscCatId]);

  const defaultAccountId = getDefaultBankAccountId(settings.bankAccounts);
  const inlineAmountCommittedRef = useRef(false);
  const verifiedTimestamp = verifiedOfferingDates[date] ?? null;

  const formatVerifiedTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes()
    ).padStart(2, "0")}`;
  };

  const activeOfferingCat = useMemo(
    () =>
      offeringCategoriesOnly.find((c) => c.id === selectedOfferingCatId) ??
      offeringCategoriesOnly[0],
    [offeringCategoriesOnly, selectedOfferingCatId]
  );

  const activeMiscCat = useMemo(
    () =>
      miscCategoriesOnly.find((c) => c.id === selectedMiscCatId) ??
      miscCategoriesOnly[0],
    [miscCategoriesOnly, selectedMiscCatId]
  );

  const isSacredItem =
    getOfferingCategoryKind(activeOfferingCat) === "sacred_item";

  // 입력 날짜의 월에 맞는 절기 1개 (선택 중인 절기 → 절기 변경 선택 → 자동 순)
  const dateMonthKey = date.slice(0, 7);
  const autoSeasonal = useMemo(
    () => pickSeasonalForDate(seasonalCategories, date),
    [seasonalCategories, date]
  );
  const shownSeasonal = useMemo(() => {
    if (activeOfferingCat && seasonalCategories.some((c) => c.id === activeOfferingCat.id)) {
      return activeOfferingCat;
    }
    if (seasonalOverride && seasonalOverride.month === dateMonthKey) {
      const picked = seasonalCategories.find((c) => c.id === seasonalOverride.id);
      if (picked) return picked;
    }
    return autoSeasonal;
  }, [activeOfferingCat, seasonalCategories, seasonalOverride, dateMonthKey, autoSeasonal]);
  const seasonalQuickSwitch = useMemo(
    () =>
      getSeasonalSiblingsForDate(seasonalCategories, date).filter(
        (c) => c.id !== shownSeasonal?.id
      ),
    [seasonalCategories, date, shownSeasonal]
  );
  const isActiveMore = moreCategories.some((c) => c.id === activeOfferingCat?.id);
  const moreExpanded = showMoreOfferings || isActiveMore;

  const pickOfferingCategory = (catId: string) => {
    setSelectedOfferingCatId(catId);
    if (seasonalCategories.some((c) => c.id === catId)) {
      setSeasonalOverride({ month: dateMonthKey, id: catId });
    }
    setTimeout(() => nameRef.current?.focus(), 20);
  };

  // 공통 후보 검색 빌더 — ★ 반드시 1자 이상 입력되었을 때만 후보를 반환 (빈칸 클릭 시 절대 펼침 금지!)
  const buildDonorCandidates = (rawQuery: string): UnifiedDonorCandidate[] => {
    const q = rawQuery.trim();
    if (q.length === 0) return [];

    const list: UnifiedDonorCandidate[] = [];
    for (const m of members) {
      if (m.status === "소천") continue;
      if (matchKoreanSearch(m.name, q)) {
        const gName =
          cellGroups.find((g) => g.id === m.cellGroupId)?.name ??
          (m.status === "새가족" ? "새가족" : m.status);
        list.push({
          key: `m-${m.id}`,
          donorType: "member",
          id: m.id,
          name: m.name,
          sub: `${formatMemberRole(m)} · ${gName}`,
        });
      }
    }

    for (const ext of externalDonors) {
      if (matchKoreanSearch(ext.name, q)) {
        list.push({
          key: `ext-${ext.id}`,
          donorType: "external",
          id: ext.id,
          name: ext.name,
          sub: "외부 후원자",
        });
      }
    }

    if ("무명".includes(q) || matchKoreanSearch("무명", q)) {
      list.push({
        key: "anon",
        donorType: "anonymous",
        name: "무명",
        sub: "무명 헌금 (내부 헌금 합산)",
      });
    }

    return list.slice(0, 8);
  };

  const unifiedCandidates = useMemo(
    () => buildDonorCandidates(nameInput),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, cellGroups, externalDonors, nameInput]
  );

  const inlineCandidates = useMemo(() => {
    if (editingCell?.field !== "donor") return [];
    return buildDonorCandidates(inlineText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, cellGroups, externalDonors, editingCell, inlineText]);

  // Family joint naming presets (+ 부부 / + 가족)
  const familyPresets = useMemo(() => {
    if (selectedCandidate?.donorType !== "member" || !selectedCandidate.id) {
      return null;
    }
    const member = members.find((m) => m.id === selectedCandidate.id);
    if (!member || member.familyLinks.length === 0) return null;

    // 부부 표기는 아내를 검색·선택해도 항상 `남편·아내` 순 (성별 정보가 없으면 선택한 성도 먼저, 4-2.32)
    const couple = getCoupleLabel(member, members);

    const livingFamily = member.familyLinks
      .map((fl) => members.find((m) => m.id === fl.memberId))
      .filter((m): m is NonNullable<typeof m> =>
        Boolean(m && m.status !== "소천")
      );

    const coupleLabel = couple?.label;
    const familyLabel =
      livingFamily.length > 0
        ? [member.name, ...livingFamily.map((f) => f.name)].join("·")
        : undefined;

    return { coupleLabel, familyLabel };
  }, [selectedCandidate, members]);

  // 십일조·감사헌금: 배우자가 연결된 성도를 고르면 부부 공동명의가 기본값
  // (개인 입력을 기억한 성도는 개인이 기본, 그 외 헌금은 개인 기본 · `+ 부부`로 전환, 4-2.32)
  // 교회 설정이 `개인 기본`이면 반대로 개인이 기본, 부부로 저장했던 성도만 부부가 기본
  const isCoupleDefaultCat = isCoupleDefaultOfferingCategory(activeOfferingCat);
  const isIndividualMode = settings.defaultOfferingMode === "individual";
  const selectedMemberIdForCouple =
    selectedCandidate?.donorType === "member" ? selectedCandidate.id : undefined;
  const isModeRemembered = Boolean(
    selectedMemberIdForCouple &&
      (
        (isIndividualMode
          ? settings.coupleOfferingMemberIds
          : settings.individualOfferingMemberIds) ?? []
      ).includes(selectedMemberIdForCouple)
  );
  const isCoupleFirst = isIndividualMode ? isModeRemembered : !isModeRemembered;
  useEffect(() => {
    if (!selectedMemberIdForCouple) return;
    const coupleLabel = familyPresets?.coupleLabel;
    if (!coupleLabel) return;
    if (isCoupleDefaultCat && isCoupleFirst) {
      setBulletinName(coupleLabel);
    } else {
      setBulletinName((prev) => (prev === coupleLabel ? "" : prev));
    }
    // 성도·헌금 항목이 바뀔 때만 기본값을 다시 채움 (칩으로 직접 바꾼 값은 유지)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMemberIdForCouple, activeOfferingCat?.id]);

  /** 십일조·감사헌금 저장 시 교회 기본 방식과 다르게 저장한 성도를 기억 (다시 기본대로 저장하면 해제) */
  const rememberCouplePreference = (memberId: string, savedBulletin: string) => {
    if (!isCoupleDefaultCat) return;
    const coupleLabel = familyPresets?.coupleLabel;
    if (!coupleLabel) return;
    const savedIndividual = savedBulletin.trim() === "";
    const savedCouple = savedBulletin.trim() === coupleLabel;
    if (!savedIndividual && !savedCouple) return;
    const individualIds = settings.individualOfferingMemberIds ?? [];
    const coupleIds = settings.coupleOfferingMemberIds ?? [];
    const without = (ids: string[]) => ids.filter((id) => id !== memberId);
    const patch: Partial<typeof settings> = {};
    if (savedIndividual) {
      if (!isIndividualMode && !individualIds.includes(memberId)) {
        patch.individualOfferingMemberIds = [...individualIds, memberId];
      }
      if (coupleIds.includes(memberId)) patch.coupleOfferingMemberIds = without(coupleIds);
    } else {
      if (isIndividualMode && !coupleIds.includes(memberId)) {
        patch.coupleOfferingMemberIds = [...coupleIds, memberId];
      }
      if (individualIds.includes(memberId)) {
        patch.individualOfferingMemberIds = without(individualIds);
      }
    }
    if (Object.keys(patch).length > 0) updateSettings(patch);
  };

  const selectCandidateAndFocusAmount = (cand: UnifiedDonorCandidate) => {
    setSelectedCandidate(cand);
    setNameInput(cand.name);
    setBulletinName("");
    setShowSuggest(false);
    setSuggestIdx(0);
    setTimeout(() => amountRef.current?.focus(), 20);
  };

  // 헌금자 이름 키보드 핸들러 (↑/↓ 화살표 선택 + Enter 확정 + Esc 닫기)
  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const isOpen =
      showSuggest &&
      nameInput.trim().length > 0 &&
      unifiedCandidates.length > 0;

    if (e.key === "ArrowDown" && isOpen) {
      e.preventDefault();
      setSuggestIdx((prev) => (prev + 1) % unifiedCandidates.length);
      return;
    }
    if (e.key === "ArrowUp" && isOpen) {
      e.preventDefault();
      setSuggestIdx(
        (prev) =>
          (prev - 1 + unifiedCandidates.length) % unifiedCandidates.length
      );
      return;
    }
    if (e.key === "Escape") {
      setShowSuggest(false);
      return;
    }

    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const trimmed = nameInput.trim();
      if (!trimmed) return;

      if (trimmed === "무명") {
        selectCandidateAndFocusAmount({
          key: "anon",
          donorType: "anonymous",
          name: "무명",
          sub: "무명 헌금",
        });
        return;
      }

      if (isOpen && !selectedCandidate) {
        const picked =
          unifiedCandidates[suggestIdx] ??
          unifiedCandidates.find((c) => c.name === trimmed) ??
          unifiedCandidates[0];
        if (picked) {
          selectCandidateAndFocusAmount(picked);
          return;
        }
      }

      if (!selectedCandidate) {
        const exact = unifiedCandidates.find((c) => c.name === trimmed);
        if (exact) {
          selectCandidateAndFocusAmount(exact);
          return;
        }
      }

      setShowSuggest(false);
      amountRef.current?.focus();
    }
  };

  // 헌금자 문자열 -> 실제 DB 엔티티(memberId / externalDonorId / donorType / bulletinName) 해석 공통 함수
  const resolveDonorEntity = (
    rawInput: string,
    explicitCandidate?: UnifiedDonorCandidate | null,
    explicitBulletin?: string
  ): {
    donorType: DonorType;
    memberId?: string;
    externalDonorId?: string;
    donorName: string;
    bulletinName?: string;
  } => {
    const trimmed = rawInput.trim();

    if (trimmed === "무명" || explicitCandidate?.donorType === "anonymous") {
      return {
        donorType: "anonymous",
        memberId: undefined,
        externalDonorId: undefined,
        donorName: "무명",
        bulletinName: undefined,
      };
    }

    if (explicitCandidate?.donorType === "member") {
      const bName =
        explicitBulletin &&
        explicitBulletin.trim() &&
        explicitBulletin.trim() !== explicitCandidate.name
          ? explicitBulletin.trim()
          : undefined;
      return {
        donorType: "member",
        memberId: explicitCandidate.id,
        externalDonorId: undefined,
        donorName: explicitCandidate.name,
        bulletinName: bName,
      };
    }

    if (explicitCandidate?.donorType === "external") {
      const bName =
        explicitBulletin &&
        explicitBulletin.trim() &&
        explicitBulletin.trim() !== explicitCandidate.name
          ? explicitBulletin.trim()
          : undefined;
      return {
        donorType: "external",
        memberId: undefined,
        externalDonorId: explicitCandidate.id,
        donorName: explicitCandidate.name,
        bulletinName: bName,
      };
    }

    // 1) 이름 전체가 성도·외부 헌금자와 정확히 일치하면 그대로 연결 (예: 외부 단체 `OO 교회`)
    const wholeMember = members.find((m) => m.name === trimmed && m.status !== "소천");
    if (wholeMember) {
      return {
        donorType: "member",
        memberId: wholeMember.id,
        externalDonorId: undefined,
        donorName: wholeMember.name,
        bulletinName:
          explicitBulletin && explicitBulletin.trim() && explicitBulletin.trim() !== wholeMember.name
            ? explicitBulletin.trim()
            : undefined,
      };
    }
    const wholeExt = externalDonors.find((d) => d.name === trimmed);
    if (wholeExt) {
      return {
        donorType: "external",
        memberId: undefined,
        externalDonorId: wholeExt.id,
        donorName: wholeExt.name,
        bulletinName: undefined,
      };
    }

    // 2) `김영희, 홍길동` · `홍길동·김영희` · `홍길동 가정` 등 공동명의 → 내부 성도로 연결
    //    (성도와 일치하는 이름이 있으면 절대 외부 후원자로 자동 등록하지 않음, 부부는 `남편·아내` 순, 4-2.32)
    const joint = resolveJointMembers(trimmed, members);
    if (joint) {
      return {
        donorType: "member",
        memberId: joint.primary.id,
        externalDonorId: undefined,
        donorName: joint.primary.name,
        bulletinName: joint.bulletinName !== joint.primary.name ? joint.bulletinName : undefined,
      };
    }

    // 3) 외부 헌금자 공동명의 (예: `홍길동·김영희` 중 대표가 외부 주소록에 있는 경우)
    const isJointFormat = /[,，·・/&+]/.test(trimmed) || /\s*가정$/.test(trimmed);
    const primaryToken = isJointFormat
      ? trimmed
          .replace(/\s*가정$/, "")
          .split(/[,，·・/&+]/)[0]
          .trim()
      : trimmed;
    const jointLabel = isJointFormat
      ? trimmed
          .split(/\s*[,，·・/&+]\s*/)
          .filter(Boolean)
          .join("·")
      : undefined;

    const exactExt = externalDonors.find((d) => d.name === primaryToken);
    if (exactExt) {
      return {
        donorType: "external",
        memberId: undefined,
        externalDonorId: exactExt.id,
        donorName: exactExt.name,
        bulletinName: jointLabel,
      };
    }

    const createdExt = addExternalDonor({
      name: primaryToken || trimmed,
      memo: "수입 입력 시 자동 등록",
    });
    return {
      donorType: "external",
      memberId: undefined,
      externalDonorId: createdExt.id,
      donorName: createdExt.name,
      bulletinName: jointLabel,
    };
  };

  // [모드 1] 헌금 입력 저장
  const commitOfferingRow = (overrideAmount?: number) => {
    const trimmedName = nameInput.trim();
    const finalAmount = overrideAmount ?? amount;

    if (!trimmedName) {
      nameRef.current?.focus();
      return;
    }
    if (!isSacredItem && finalAmount <= 0) {
      amountRef.current?.focus();
      return;
    }
    // 결재 완료(확인 잠금)된 달이면 입력값을 지우지 않고 안내만
    if (guardFinanceDates([date])) return;

    const resolved = resolveDonorEntity(
      trimmedName,
      selectedCandidate,
      bulletinName
    );
    if (selectedCandidate?.donorType === "member" && selectedCandidate.id) {
      rememberCouplePreference(selectedCandidate.id, bulletinName);
    }

    const created = addOffering({
      date,
      donorType: resolved.donorType,
      memberId: resolved.memberId,
      externalDonorId: resolved.externalDonorId,
      donorName: resolved.donorName,
      bulletinName: resolved.bulletinName,
      categoryId: activeOfferingCat?.id ?? selectedOfferingCatId,
      categoryName: activeOfferingCat?.name ?? "헌금",
      method: defaultMethod,
      accountId: defaultAccountId,
      amount: Math.max(0, finalAmount),
      memo: memoInput.trim() || undefined,
    });

    setLastAddedId(created.id);
    setTimeout(() => {
      setLastAddedId((curr) => (curr === created.id ? null : curr));
    }, 2600);

    setNameInput("");
    setSelectedCandidate(null);
    setBulletinName("");
    setAmount(0);
    setMemoInput("");
    setShowSuggest(false);
    setSuggestIdx(0);

    const amountLabel =
      finalAmount > 0
        ? formatKRW(finalAmount)
        : memoInput.trim()
        ? `헌물(${memoInput.trim()})`
        : "헌물(0원)";
    showToast(
      `${resolved.bulletinName || resolved.donorName} · ${
        activeOfferingCat?.name ?? "헌금"
      } ${amountLabel} 저장됨`
    );
    setTimeout(() => nameRef.current?.focus(), 20);
  };

  // [모드 2] 기타 수입 입력 저장 (영수증·주보·외부헌금자 주소록 100% 자동 제외, 주통장·결산 수입 정상 합산)
  const commitMiscIncomeRow = (overrideAmount?: number) => {
    const finalAmount = overrideAmount ?? miscAmount;
    if (finalAmount <= 0) {
      miscAmountRef.current?.focus();
      return;
    }
    if (guardFinanceDates([date])) return;
    const catName = activeMiscCat?.name ?? "기타수입";
    const sourceLabel = miscSourceInput.trim() || catName;

    const created = addOffering({
      date,
      donorType: "anonymous",
      memberId: undefined,
      externalDonorId: undefined,
      donorName: sourceLabel,
      bulletinName: undefined,
      categoryId: activeMiscCat?.id ?? selectedMiscCatId,
      categoryName: catName,
      method: miscMethod,
      accountId: defaultAccountId,
      amount: finalAmount,
      memo: miscMemoInput.trim() || undefined,
    });

    setLastAddedId(created.id);
    setTimeout(() => {
      setLastAddedId((curr) => (curr === created.id ? null : curr));
    }, 2600);

    setMiscSourceInput("");
    setMiscAmount(0);
    setMiscMemoInput("");

    showToast(`${catName} (${sourceLabel}) ${formatKRW(finalAmount)} 저장됨`);
    setTimeout(() => miscSourceRef.current?.focus(), 20);
  };

  // [상단 총액] 주정헌금·교회학교 — 이름 검색 없이 금액만 → 무명(내부 헌금) 1건 저장
  const commitLumpSum = (cat: OfferingCategoryItem, overrideAmount?: number) => {
    const finalAmount = overrideAmount ?? lumpAmounts[cat.id] ?? 0;
    if (finalAmount <= 0) {
      lumpRefs.current[cat.id]?.focus();
      return;
    }
    if (guardFinanceDates([date])) return;
    // 총액 입력은 항상 성전(현금) 헌금으로 기록 — 계좌 입금분은 개별 입력·CSV 매칭 사용
    const method: OfferingMethod = "성전";
    const created = addOffering({
      date,
      donorType: "anonymous",
      memberId: undefined,
      externalDonorId: undefined,
      donorName: "무명",
      bulletinName: undefined,
      categoryId: cat.id,
      categoryName: cat.name,
      method,
      accountId: defaultAccountId,
      amount: finalAmount,
      memo: undefined,
    });
    setLastAddedId(created.id);
    setTimeout(() => {
      setLastAddedId((curr) => (curr === created.id ? null : curr));
    }, 2600);
    setLumpAmounts((prev) => ({ ...prev, [cat.id]: 0 }));
    showToast(`${cat.name} 총액 ${formatKRW(finalAmount)} 저장됨`);
    setTimeout(() => lumpRefs.current[cat.id]?.focus(), 20);
  };

  const handleAmountEnter = (parsedAmount: number) => {
    if (isSacredItem && parsedAmount <= 0) {
      setAmount(0);
      memoRef.current?.focus();
      return;
    }
    commitOfferingRow(parsedAmount);
  };

  // 그 주 전체 헌금·수입 내역
  const dateOfferings = useMemo(
    () =>
      offerings
        .filter((o) => o.date === date)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [offerings, date]
  );

  // 설정에서 삭제된 구 헌금 항목이 과거 기록에 남아 있을 경우 원래 항목명 보존
  const legacyCategoriesForDate = useMemo(() => {
    const knownIds = new Set(settings.offeringCategories.map((c) => c.id));
    const map = new Map<
      string,
      { id: string; name: string; kind: ReturnType<typeof getOfferingCategoryKind> }
    >();
    for (const o of dateOfferings) {
      if (!knownIds.has(o.categoryId) && !map.has(o.categoryId)) {
        const preservedName = o.categoryName?.trim() || "(구) 기타헌금";
        map.set(o.categoryId, {
          id: o.categoryId,
          name: preservedName,
          kind: getOfferingCategoryKind({ id: o.categoryId, name: preservedName }),
        });
      }
    }
    return Array.from(map.values());
  }, [settings.offeringCategories, dateOfferings]);

  // 항목순 정렬 가중치: 위쪽 헌금 버튼 순서 → 구 헌금 항목 → 기타 수입 버튼 순서 → 구 기타 수입
  const categoryOrderMap = useMemo(() => {
    const order = new Map<string, number>();
    [...lumpSumCategories, ...offeringCategoriesOnly].forEach((c, idx) =>
      order.set(c.id, idx)
    );
    // 숨김 항목의 기존 기록은 구 항목과 같은 위치로
    settings.offeringCategories
      .filter((c) => c.isHidden)
      .forEach((c, idx) =>
        order.set(
          c.id,
          (getOfferingCategoryKind(c) === "non_donation" ? 3000 : 1000) + 500 + idx
        )
      );
    const legacyOff = legacyCategoriesForDate
      .filter((c) => c.kind !== "non_donation")
      .sort((a, b) => a.name.localeCompare(b.name, "ko"));
    legacyOff.forEach((c, idx) => order.set(c.id, 1000 + idx));
    miscCategoriesOnly.forEach((c, idx) => order.set(c.id, 2000 + idx));
    const legacyMisc = legacyCategoriesForDate
      .filter((c) => c.kind === "non_donation")
      .sort((a, b) => a.name.localeCompare(b.name, "ko"));
    legacyMisc.forEach((c, idx) => order.set(c.id, 3000 + idx));
    return order;
  }, [
    lumpSumCategories,
    offeringCategoriesOnly,
    miscCategoriesOnly,
    legacyCategoriesForDate,
    settings.offeringCategories,
  ]);

  const visibleRows = useMemo(() => {
    const filtered = dateOfferings.filter((o) => {
      if (tableFilterCatId !== "all" && o.categoryId !== tableFilterCatId) {
        return false;
      }
      if (methodFilter !== "all" && o.method !== methodFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hit =
          matchKoreanSearch(o.donorName, q) ||
          (o.bulletinName ? matchKoreanSearch(o.bulletinName, q) : false) ||
          (o.memo ? o.memo.toLowerCase().includes(q) : false) ||
          o.categoryName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    if (tableSortMode === "latest") {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      const oa = categoryOrderMap.get(a.categoryId) ?? 9999;
      const ob = categoryOrderMap.get(b.categoryId) ?? 9999;
      if (oa !== ob) return oa - ob;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    dateOfferings,
    tableFilterCatId,
    methodFilter,
    searchQuery,
    tableSortMode,
    categoryOrderMap,
  ]);

  const visibleSum = useMemo(
    () => visibleRows.reduce((s, r) => s + r.amount, 0),
    [visibleRows]
  );

  const categorySummary = useMemo(() => {
    const base = settings.offeringCategories.map((cat) => {
      const matched = dateOfferings.filter((o) => o.categoryId === cat.id);
      return {
        category: cat,
        kind: getOfferingCategoryKind(cat),
        isLegacy: false,
        count: matched.length,
        sum: matched.reduce((s, r) => s + r.amount, 0),
      };
    });
    for (const leg of legacyCategoriesForDate) {
      const matched = dateOfferings.filter((o) => o.categoryId === leg.id);
      base.push({
        category: {
          id: leg.id,
          name: leg.name,
          kind: leg.kind,
        },
        kind: leg.kind,
        isLegacy: true,
        count: matched.length,
        sum: matched.reduce((s, r) => s + r.amount, 0),
      });
    }
    return base;
  }, [settings.offeringCategories, legacyCategoriesForDate, dateOfferings]);

  const offeringSummaryRows = useMemo(
    () => categorySummary.filter((c) => c.kind !== "non_donation"),
    [categorySummary]
  );

  const miscSummaryRows = useMemo(
    () => categorySummary.filter((c) => c.kind === "non_donation"),
    [categorySummary]
  );

  const offeringOnlyTotal = useMemo(
    () => ({
      count: offeringSummaryRows.reduce((s, r) => s + r.count, 0),
      sum: offeringSummaryRows.reduce((s, r) => s + r.sum, 0),
    }),
    [offeringSummaryRows]
  );

  const dateTotalSum = useMemo(
    () => dateOfferings.reduce((s, r) => s + r.amount, 0),
    [dateOfferings]
  );

  // 항목별 합계 클릭 → 해당 날짜 명단 모달 (입력 칸·선택 헌금은 그대로, 4-2.35)
  const [summaryList, setSummaryList] = useState<
    | { kind: "category"; categoryId: string }
    | { kind: "offering" }
    | { kind: "all" }
    | null
  >(null);
  const summaryListView = useMemo(() => {
    if (!summaryList) return null;
    const order = new Map(categorySummary.map((c, i) => [c.category.id, i] as const));
    const infoOf = (o: OfferingRecord) => {
      const sum = categorySummary.find((c) => c.category.id === o.categoryId);
      const name = sum?.category.name ?? (o.categoryName?.trim() || "기타헌금");
      const kind =
        sum?.kind ??
        getOfferingCategoryKind({
          id: o.categoryId,
          name: o.categoryName ?? "",
        } as OfferingCategoryItem);
      return { name, kind, isMisc: kind === "non_donation" };
    };
    const picked = dateOfferings.filter((o) => {
      if (summaryList.kind === "all") return true;
      if (summaryList.kind === "offering") return !infoOf(o).isMisc;
      return o.categoryId === summaryList.categoryId;
    });
    const sorted = [...picked].sort((a, b) => {
      const ca = order.get(a.categoryId) ?? 999;
      const cb = order.get(b.categoryId) ?? 999;
      if (ca !== cb) return ca - cb;
      return (a.createdAt || "").localeCompare(b.createdAt || "");
    });
    const rows: OfferingSummaryListRow[] = sorted.map((o) => {
      const info = infoOf(o);
      return {
        id: o.id,
        categoryLabel: info.name,
        categoryDotCls: info.isMisc
          ? "bg-slate-400"
          : getOfferingPastelStyle(info.name, info.kind).dotCls,
        who: info.isMisc
          ? o.donorName?.trim() || info.name
          : getOfferingDonorLabel(o, settings.offeringCategories),
        isExternal: !info.isMisc && o.donorType === "external",
        memo: o.memo?.trim() || undefined,
        amount: o.amount,
        method: o.method,
      };
    });
    const title =
      summaryList.kind === "all"
        ? "전체 수입 명단"
        : summaryList.kind === "offering"
        ? "헌금 수입 명단"
        : `${
            categorySummary.find((c) => c.category.id === summaryList.categoryId)
              ?.category.name ?? "항목"
          } 명단`;
    return {
      title,
      subtitle: `${formatShortDate(date)} · ${rows.length}건 · ${formatKRW(
        rows.reduce((s, r) => s + r.amount, 0)
      )}`,
      rows,
      showCategory: summaryList.kind !== "category",
    };
  }, [summaryList, categorySummary, dateOfferings, settings.offeringCategories, date]);

  const methodSummary = useMemo(() => {
    const sanctuary = dateOfferings.filter((o) => o.method === "성전");
    const account = dateOfferings.filter((o) => o.method === "계좌");
    return {
      sanctuaryCount: sanctuary.length,
      sanctuarySum: sanctuary.reduce((s, r) => s + r.amount, 0),
      accountCount: account.length,
      accountSum: account.reduce((s, r) => s + r.amount, 0),
    };
  }, [dateOfferings]);

  const recentWeeksSummary = useMemo(() => {
    const map: Record<string, { sum: number; count: number }> = {};
    for (const o of offerings) {
      if (!map[o.date]) map[o.date] = { sum: 0, count: 0 };
      map[o.date].sum += o.amount;
      map[o.date].count += 1;
    }
    return Object.entries(map)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 4)
      .map(([d, info]) => ({ date: d, ...info }));
  }, [offerings]);

  // ===== 인라인 셀 편집 (실제 DB & 성도 ID 완벽 동기화!) =====
  // 전체 총 내역 '항목' 자동완성 후보 (사용 중 항목만 — 과거 항목은 이미 선택된 행에서만 유지)
  const categoryComboOptions = useMemo(
    () =>
      settings.offeringCategories
        .filter((c) => !c.isHidden)
        .map((c) => ({ id: c.id, name: c.name })),
    [settings.offeringCategories]
  );

  const startInlineEdit = (row: OfferingRecord, field: InlineEditField) => {
    setEditingCell({ id: row.id, field });
    setInlineSuggestOpen(false);
    setInlineSuggestIdx(0);
    if (field === "donor") {
      setInlineText(row.bulletinName || row.donorName);
    } else if (field === "memo") {
      setInlineText(row.memo ?? "");
    } else if (field === "amount") {
      inlineAmountCommittedRef.current = false;
      setInlineAmount(row.amount);
    }
  };

  const commitInlineDonorWithCandidate = (
    row: OfferingRecord,
    cand?: UnifiedDonorCandidate
  ) => {
    const cat = settings.offeringCategories.find(
      (c) => c.id === row.categoryId
    );
    const rowKind = getOfferingCategoryKind(
      cat ?? { id: row.categoryId, name: row.categoryName }
    );
    const trimmed = (cand ? cand.name : inlineText).trim();
    setEditingCell(null);
    setInlineSuggestOpen(false);
    setInlineSuggestIdx(0);

    if (!trimmed) return;
    if (!cand && trimmed === (row.bulletinName || row.donorName)) return;

    // 기타 수입 행의 경우 출처 텍스트만 갱신 (성도/영수증 연결 금지)
    if (rowKind === "non_donation") {
      const applied = updateOffering(row.id, {
        donorType: "anonymous",
        memberId: undefined,
        externalDonorId: undefined,
        donorName: trimmed,
        bulletinName: undefined,
      });
      if (!applied) return;
      showToast("기타 수입 내역/출처가 저장되었습니다.");
      return;
    }

    if (guardFinanceDates([row.date])) return;
    const resolved = resolveDonorEntity(trimmed, cand);
    const applied = updateOffering(row.id, {
      donorType: resolved.donorType,
      memberId: resolved.memberId,
      externalDonorId: resolved.externalDonorId,
      donorName: resolved.donorName,
      bulletinName: resolved.bulletinName,
    });
    if (!applied) return;

    const linkBadge =
      resolved.donorType === "member"
        ? "교적 성도 연동"
        : resolved.donorType === "anonymous"
        ? "무명(내부)"
        : "외부 후원자 연동";
    showToast(
      `'${resolved.bulletinName || resolved.donorName}' (${linkBadge}) 저장 완료`
    );
  };

  const saveInlineAmount = (row: OfferingRecord, nextVal: number) => {
    if (inlineAmountCommittedRef.current) return;
    inlineAmountCommittedRef.current = true;
    setEditingCell(null);
    const cat = settings.offeringCategories.find((c) => c.id === row.categoryId);
    const allowZero =
      getOfferingCategoryKind(
        cat ?? { id: row.categoryId, name: row.categoryName }
      ) === "sacred_item";
    if (!allowZero && nextVal <= 0) return;
    const safeVal = Math.max(0, nextVal);
    if (safeVal === row.amount) return;
    if (!updateOffering(row.id, { amount: safeVal })) return;
    showToast("금액이 즉시 저장되었습니다.");
  };

  const saveInlineMemo = (row: OfferingRecord) => {
    const trimmed = inlineText.trim();
    setEditingCell(null);
    if (trimmed === (row.memo ?? "")) return;
    if (!updateOffering(row.id, { memo: trimmed || undefined })) return;
    showToast("비고가 즉시 저장되었습니다.");
  };

  // 주보용 헌금자 명단 복사 (기타 수입 100% 제외 · 삭제된 구 헌금 항목 & 성물 품목 포함)
  const handleCopyBulletinList = async () => {
    if (dateOfferings.length === 0) {
      showToast(`${formatDotDate(date)}에 입력된 내역이 없습니다.`);
      return;
    }
    const lines: string[] = [`[${formatDotDate(date)} 주일 헌금하신 분들]`];
    const allOfferingCats = [
      ...settings.offeringCategories.map((c) => ({
        id: c.id,
        name: c.name,
        kind: getOfferingCategoryKind(c),
      })),
      ...legacyCategoriesForDate,
    ];
    for (const cat of allOfferingCats) {
      if (cat.kind === "non_donation") continue;

      const catRecs = dateOfferings.filter((r) => r.categoryId === cat.id);
      if (catRecs.length === 0) continue;

      if (cat.kind === "sacred_item") {
        const sacredEntries = catRecs.map((r) => {
          const baseName =
            r.donorType === "anonymous"
              ? "무명"
              : (r.bulletinName?.trim() || r.donorName).trim();
          const itemNote = r.memo?.trim();
          return itemNote ? `${baseName} (${itemNote})` : baseName;
        });
        lines.push(`• ${cat.name}: ${sacredEntries.join(", ")}`);
        continue;
      }

      const rawNames = catRecs
        .filter((r) => r.donorType !== "anonymous")
        .map((r) => (r.bulletinName?.trim() || r.donorName).trim());

      const uniqueNames: string[] = [];
      const jointTokens = new Set<string>();
      for (const n of rawNames) {
        if (n.includes("·")) {
          n.split("·").forEach((tok) => jointTokens.add(tok.trim()));
        }
      }
      for (const n of rawNames) {
        if (uniqueNames.includes(n)) continue;
        if (!n.includes("·") && jointTokens.has(n)) continue;
        uniqueNames.push(n);
      }

      // 상단 총액(주정헌금·교회학교)은 무명 합산 1건이므로 이름이 있는 경우만 표기
      const isLumpSumCat = lumpSumCategories.some((c) => c.id === cat.id);
      const anonCount = isLumpSumCat
        ? 0
        : catRecs.filter((r) => r.donorType === "anonymous").length;
      const parts = [...uniqueNames];
      if (anonCount > 0) parts.push(`무명(${anonCount}명)`);
      if (parts.length === 0) continue;
      lines.push(`• ${cat.name}: ${parts.join(", ")}`);
    }

    const text = lines.join("\n");
    setBulletinPreview(text);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBulletin(true);
      setTimeout(() => setCopiedBulletin(false), 2500);
      showToast("주보용 헌금자 명단(기타수입·금액 제외)이 복사되었습니다.");
    } catch {
      showToast("아래 미리보기에서 명단을 복사해 주세요.");
    }
  };

  return (
    <div className="w-full min-w-0 max-w-full overflow-x-clip space-y-4">
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 rounded-xl bg-slate-900 text-white px-4 py-3 text-xs sm:text-sm font-semibold shadow-xl flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-teal-400 shrink-0" />
          {toast}
        </div>
      )}

      {/* 1. 통합 수입 입력 카드: 상단 주일 날짜 헤더 바 + 모드 스위치 + 입력 영역 */}
      <div className="bg-white rounded-2xl border border-slate-300 border-t-2 border-t-teal-600/80 shadow-sm overflow-visible min-w-0 max-w-full">
      <div className="px-4 py-3 bg-teal-50/30 border-b border-slate-200 rounded-t-2xl flex flex-wrap items-center justify-between gap-2 min-w-0 max-w-full">
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 min-w-0 xl:shrink-0">
          <DateBadgePicker
            value={date}
            onChange={setDate}
            ariaLabel="헌금 주일 날짜 선택"
            badgeText={recentSundayDates[0] === date ? "최근" : undefined}
            tone="teal"
            fixedWidth
          />
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-1">
            {recentSundayDates.slice(0, 4).map((d, idx) => (
              <button
                key={d}
                type="button"
                onClick={() => setDate(d)}
                className={`${UI_DATE_SHORTCUT_BTN_COMPACT} ${
                  idx === 3
                    ? "xl:hidden 2xl:inline-flex"
                    : idx === 2
                    ? "xl:max-[1439px]:hidden"
                    : ""
                } ${
                  date === d
                    ? "bg-teal-700 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200"
                }`}
              >
                {formatShortDate(d)}
              </button>
            ))}
            <DatePickButton
              tone="teal"
              value={date}
              onPick={setDate}
              labelClassName="xl:hidden 2xl:inline"
            />
          </div>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center justify-end gap-1 min-w-0 max-w-full xl:shrink-0">
          <button
            type="button"
            onClick={() => setIsExternalModalOpen(true)}
            className={`${UI_TOOLBAR_BTN_COMPACT} bg-white hover:bg-slate-50 border border-slate-300 text-slate-800`}
          >
            <BookUser className={`${UI_TOOLBAR_ICON} xl:hidden text-teal-700`} />
            외부 헌금자 관리 ({externalDonors.length})
          </button>
          <button
            type="button"
            onClick={() => setIsCsvOpen(true)}
            className={`${UI_TOOLBAR_BTN_COMPACT} bg-white hover:bg-slate-50 border border-slate-300 text-slate-800`}
          >
            <FileSpreadsheet className={`${UI_TOOLBAR_ICON} xl:hidden text-sky-700`} />
            계좌 CSV 매칭
          </button>
          <button
            type="button"
            onClick={handleCopyBulletinList}
            className={`${UI_TOOLBAR_BTN_COMPACT} bg-white hover:bg-slate-50 border border-slate-300 text-slate-800`}
          >
            {copiedBulletin ? (
              <>
                <Check className={`${UI_TOOLBAR_ICON} xl:hidden text-teal-600`} />
                복사됨
              </>
            ) : (
              <>
                <Copy className={`${UI_TOOLBAR_ICON} xl:hidden text-teal-700`} />
                주보용 명단 복사
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsTrashOpen(true)}
            className={`${UI_TOOLBAR_BTN_COMPACT} bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700`}
          >
            <ArchiveRestore className={`${UI_TOOLBAR_ICON} xl:hidden`} />
            삭제 기록 ({deletedOfferings.length})
          </button>
        </div>
      </div>

      {/* 2. [헌금 입력 | 기타 수입 입력] 모드 분리 + 종류 알약 상단 배치 (같은 카드 안) */}
      <div>
        {/* 모드 스위치 바 */}
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-200/80">
            <button
              type="button"
              onClick={() => {
                setInputMode("offering");
                setTimeout(() => nameRef.current?.focus(), 20);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                inputMode === "offering"
                  ? "bg-white text-teal-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              헌금 입력
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode("misc");
                setTimeout(() => miscSourceRef.current?.focus(), 20);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                inputMode === "misc"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              기타 수입 입력
            </button>
          </div>

          {inputMode === "misc" && (
            <span className="text-xs text-slate-500">
              이자·회비 등 기타 수입은 주통장·결산에는 합산되며 기부금 영수증 및
              주보 명단에서는 자동 제외됩니다
            </span>
          )}
        </div>

        {inputMode === "offering" ? (
          <div className="p-4 space-y-3.5">
            {/* 맨 위: 상단 총액 1건 전용 (주정헌금 · 교회학교) — 이름 검색 없이 금액만 Enter */}
            {lumpSumCategories.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {lumpSumCategories.map((cat) => {
                  const pastel = getOfferingPastelStyle(
                    cat.name,
                    getOfferingCategoryKind(cat)
                  );
                  const lumpAmount = lumpAmounts[cat.id] ?? 0;
                  return (
                    <div
                      key={cat.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2 min-w-0"
                    >
                      <div className="flex items-center gap-1.5 shrink-0 min-w-[92px]">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${pastel.dotCls}`}
                        />
                        <span className="text-sm font-extrabold text-slate-900 whitespace-nowrap">
                          {cat.name}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
                          총액
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <KoreanAmountInput
                          ref={(el) => {
                            lumpRefs.current[cat.id] = el;
                          }}
                          value={lumpAmount}
                          onChange={(v) =>
                            setLumpAmounts((prev) => ({ ...prev, [cat.id]: v }))
                          }
                          onEnter={(parsed) => commitLumpSum(cat, parsed)}
                          placeholder="총액 (예: 35만) 후 Enter"
                          inlineHint
                          className="h-[40px] border border-slate-300 focus:border-teal-600 py-0 text-sm font-extrabold"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => commitLumpSum(cat)}
                        disabled={lumpAmount <= 0}
                        className="h-[40px] inline-flex items-center justify-center gap-1 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold disabled:bg-slate-200 disabled:text-slate-400 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        저장
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 개인별 헌금 버튼: 상시 8개 + 당월 절기 1개(자동) + `+ 특별헌금` 펼치기 */}
            <div className="flex flex-wrap items-center gap-1">
              {[
                ...regularCategories,
                ...(shownSeasonal ? [shownSeasonal] : []),
                ...(moreExpanded ? moreCategories : []),
              ].map((cat) => {
                const active = activeOfferingCat?.id === cat.id;
                const kind = getOfferingCategoryKind(cat);
                const pastel = getOfferingPastelStyle(cat.name, kind);
                const count =
                  categorySummary.find((c) => c.category.id === cat.id)
                    ?.count ?? 0;
                const isSeasonalPill = shownSeasonal?.id === cat.id;
                const isMorePill = moreCategories.some((c) => c.id === cat.id);

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => pickOfferingCategory(cat.id)}
                    title={
                      isSeasonalPill
                        ? "이 달의 절기헌금"
                        : isMorePill
                        ? "비정기 특별헌금"
                        : undefined
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-xs font-bold leading-5 border transition-all ${
                      // 미선택은 무채색으로 통일, 선택된 1개만 헌금 고유 색 강조
                      active ? pastel.pillActive : OFFERING_PILL_IDLE
                    } ${isMorePill && !active ? "border-dashed border-slate-300" : ""}`}
                  >
                    {isSeasonalPill && (
                      <span
                        className={`text-[9px] font-extrabold px-1 py-0.5 rounded leading-none ${
                          active ? "bg-white/25 text-white" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        절기
                      </span>
                    )}
                    <span>{cat.name}</span>
                    {count > 0 && (
                      <span
                        className={`text-[10px] px-1 py-0.5 rounded-full leading-none tabular-nums ${
                          active ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* 12월 성탄감사 ↔ 송구영신 등 같은 달 절기 빠른 전환 */}
              {seasonalQuickSwitch.map((cat) => (
                <button
                  key={`swap-${cat.id}`}
                  type="button"
                  onClick={() => pickOfferingCategory(cat.id)}
                  title={`${cat.name}(으)로 전환`}
                  className={`inline-flex items-center gap-1 px-2 py-[3px] rounded-full text-xs font-bold leading-5 border transition-colors ${OFFERING_PILL_IDLE}`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  {cat.name}
                </button>
              ))}

              {/* + 특별헌금 펼치기 */}
              {moreCategories.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (moreExpanded && isActiveMore) {
                      // 특별헌금 선택 중에 접으면 상시 첫 항목으로 복귀
                      const first = regularCategories[0];
                      if (first) setSelectedOfferingCatId(first.id);
                    }
                    setShowMoreOfferings(!moreExpanded);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-xs font-bold leading-5 border transition-colors ${
                    moreExpanded
                      ? "bg-slate-800 text-white border-slate-800"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {moreExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  특별헌금({moreCategories.length})
                </button>
              )}
            </div>

            {/* 아래쪽 입력 줄: [헌금 1글자 배지] 이름 → 금액 → 비고 → [성전 | 계좌] → + 추가 */}
            <div className="flex flex-col md:flex-row md:items-start gap-2.5">
              {/* 0) 현재 선택된 헌금 첫 글자 배지 + 1) 헌금자 이름 (컴팩트 폭, 4-2.32) */}
              <div className="md:w-[244px] xl:w-[268px] md:shrink-0 min-w-0">
              <div className="flex items-start gap-1.5">
                {activeOfferingCat && (
                  <span
                    title={activeOfferingCat.name}
                    aria-label={`현재 헌금: ${activeOfferingCat.name}`}
                    className={`mt-[5px] w-9 h-9 rounded-lg font-bold text-sm flex items-center justify-center shrink-0 border select-none ${
                      getOfferingPastelStyle(
                        activeOfferingCat.name,
                        getOfferingCategoryKind(activeOfferingCat)
                      ).pillActive
                    }`}
                  >
                    {Array.from(activeOfferingCat.name.trim())[0] ?? "헌"}
                  </span>
                )}
              <div className="relative flex-1 min-w-0">
                <input
                  ref={nameRef}
                  type="text"
                  value={nameInput}
                  onFocus={() => {
                    if (nameInput.trim().length > 0) setShowSuggest(true);
                  }}
                  onBlur={() => setTimeout(() => setShowSuggest(false), 160)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNameInput(val);
                    setSelectedCandidate(null);
                    setBulletinName("");
                    setSuggestIdx(0);
                    setShowSuggest(val.trim().length > 0);
                  }}
                  onKeyDown={handleNameKeyDown}
                  placeholder="헌금자 이름(초성)·무명"
                  className="w-full h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                />

                {showSuggest &&
                  nameInput.trim().length > 0 &&
                  unifiedCandidates.length > 0 && (
                    <div className="absolute left-0 right-0 top-[50px] z-30 rounded-xl bg-white border border-slate-300 shadow-xl max-h-56 overflow-y-auto py-1">
                      {unifiedCandidates.map((cand, idx) => {
                        const highlighted = idx === suggestIdx;
                        return (
                          <button
                            key={cand.key}
                            type="button"
                            onMouseEnter={() => setSuggestIdx(idx)}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              selectCandidateAndFocusAmount(cand);
                            }}
                            className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between gap-2 transition-colors ${
                              highlighted
                                ? "bg-teal-50 text-teal-950 font-bold"
                                : "hover:bg-slate-50 text-slate-800"
                            }`}
                          >
                            <span className="font-bold text-slate-900">
                              {cand.name}
                            </span>
                            <span className="text-[12px] text-slate-500 truncate">
                              {cand.sub}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

              </div>
              </div>

                {/* 부부·가족 공동명의 원클릭 칩 + 공동명의 표기명 — 한 줄 배치 (4-2.35, 이름 칸 전체 폭 사용) */}
                {selectedCandidate?.donorType === "member" && familyPresets && (
                  <div className="mt-1.5 flex items-center flex-wrap gap-1.5">
                    {familyPresets.coupleLabel && (
                      <button
                        type="button"
                        onClick={() =>
                          setBulletinName(
                            bulletinName === familyPresets.coupleLabel
                              ? ""
                              : familyPresets.coupleLabel!
                          )
                        }
                        title="부부 공동명의로 표기"
                        className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-md text-xs font-bold border whitespace-nowrap transition-colors ${
                          bulletinName === familyPresets.coupleLabel
                            ? "bg-teal-700 text-white border-teal-700"
                            : "bg-white text-teal-900 border-slate-300 hover:bg-teal-50"
                        }`}
                      >
                        + 부부
                      </button>
                    )}
                    {familyPresets.familyLabel &&
                      familyPresets.familyLabel !==
                        familyPresets.coupleLabel && (
                        <button
                          type="button"
                          onClick={() =>
                            setBulletinName(
                              bulletinName === familyPresets.familyLabel
                                ? ""
                                : familyPresets.familyLabel!
                            )
                          }
                          title="가족 공동명의로 표기"
                          className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-md text-xs font-bold border whitespace-nowrap transition-colors ${
                            bulletinName === familyPresets.familyLabel
                              ? "bg-sky-700 text-white border-sky-700"
                              : "bg-white text-sky-900 border-slate-300 hover:bg-sky-50"
                          }`}
                        >
                          + 가족
                        </button>
                      )}
                    {isCoupleDefaultCat && familyPresets.coupleLabel && (
                      <span
                        className="shrink-0 text-[11px] text-slate-400 whitespace-nowrap"
                        title={
                          isIndividualMode
                            ? "우리 교회는 개인 입력이 기본입니다. 부부로 저장하면 이 성도는 다음부터 부부가 기본값이 됩니다."
                            : "십일조·감사헌금은 부부 공동명의가 기본입니다. 개인으로 저장하면 이 성도는 다음부터 개인이 기본값이 됩니다."
                        }
                      >
                        {isIndividualMode
                          ? isModeRemembered
                            ? "부부 기억"
                            : "개인 기본"
                          : isModeRemembered
                          ? "개인 기억"
                          : "부부 기본"}
                      </span>
                    )}
                    {bulletinName && (
                      <input
                        type="text"
                        value={bulletinName}
                        onChange={(e) => setBulletinName(e.target.value)}
                        placeholder="주보 표기명"
                        title={bulletinName}
                        className="flex-1 min-w-[80px] w-0 rounded-md border border-teal-300 bg-teal-50/40 px-1.5 py-0.5 text-xs font-bold text-teal-950"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* 2) 금액 */}
              <div className="md:flex-1 md:min-w-0">
                <KoreanAmountInput
                  ref={amountRef}
                  value={amount}
                  onChange={setAmount}
                  onEnter={handleAmountEnter}
                  placeholder={
                    isSacredItem
                      ? "금액 (헌물 시 비우고 Enter)"
                      : "금액 (예: 5만, 3.5만)"
                  }
                  compactHint
                  className="border border-slate-300 focus:border-teal-600 py-2.5 text-base font-extrabold"
                />
              </div>

              {/* 3) 비고 (선택 / 성물 품목) */}
              <div className="md:flex-1 md:min-w-0">
                <input
                  ref={memoRef}
                  type="text"
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      commitOfferingRow();
                    }
                  }}
                  placeholder={
                    isSacredItem
                      ? "성물 품목명 (예: 강단 꽃꽂이)"
                      : "비고 (선택)"
                  }
                  className="w-full h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              {/* 4) [성전 | 계좌] 오른쪽 끝 배치 */}
              <div className="md:w-[124px] md:shrink-0">
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-300 h-[46px]">
                  {(["성전", "계좌"] as OfferingMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDefaultMethod(m)}
                      className={`rounded-lg text-xs font-extrabold transition-all ${
                        defaultMethod === m
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5) + 추가 */}
              <div className="md:w-[76px] md:shrink-0">
                <button
                  type="button"
                  onClick={() => commitOfferingRow()}
                  disabled={!nameInput.trim() || (!isSacredItem && amount <= 0)}
                  className="w-full h-[46px] inline-flex items-center justify-center gap-1 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-extrabold disabled:bg-slate-200 disabled:text-slate-400 transition-colors shadow-xs whitespace-nowrap px-2"
                >
                  <Plus className="w-4 h-4" />
                  추가
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* 기타 수입 입력 전용 폼 (헌금자 검색칸 없이 출처 → 금액 → 비고 → [성전|계좌] → + 추가) */
          <div className="p-4 space-y-3.5">
            <div className="flex flex-wrap items-center gap-1">
              {miscCategoriesOnly.length === 0 ? (
                <span className="text-xs text-slate-400">
                  교회 설정 &gt; 재정 · 예산 설정에서 기타 수입 항목을 추가할 수
                  있습니다.
                </span>
              ) : (
                miscCategoriesOnly.map((cat) => {
                  const active = activeMiscCat?.id === cat.id;
                  const count =
                    categorySummary.find((c) => c.category.id === cat.id)
                      ?.count ?? 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedMiscCatId(cat.id);
                        setTimeout(() => miscSourceRef.current?.focus(), 20);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-xs font-bold leading-5 border transition-all ${
                        active
                          ? "bg-slate-800 text-white border-slate-800 shadow-xs"
                          : "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      <span>{cat.name}</span>
                      {count > 0 && (
                        <span
                          className={`text-[10px] px-1 py-0.5 rounded-full leading-none tabular-nums ${
                            active
                              ? "bg-white/25 text-white"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
              {/* 1) 수입 내역 / 출처 */}
              <div className="md:col-span-3">
                <input
                  ref={miscSourceRef}
                  type="text"
                  value={miscSourceInput}
                  onChange={(e) => setMiscSourceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      miscAmountRef.current?.focus();
                    }
                  }}
                  placeholder="수입 내역/출처 (예: 12월 예금 결산이자)"
                  className="w-full h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-500/20"
                />
              </div>

              {/* 2) 금액 */}
              <div className="md:col-span-3">
                <KoreanAmountInput
                  ref={miscAmountRef}
                  value={miscAmount}
                  onChange={setMiscAmount}
                  onEnter={(parsed) => commitMiscIncomeRow(parsed)}
                  placeholder="금액 (예: 12,500, 15만)"
                  compactHint
                  className="border border-slate-300 focus:border-slate-700 py-2.5 text-base font-extrabold"
                />
              </div>

              {/* 3) 비고 (선택) */}
              <div className="md:col-span-3">
                <input
                  ref={miscMemoRef}
                  type="text"
                  value={miscMemoInput}
                  onChange={(e) => setMiscMemoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      commitMiscIncomeRow();
                    }
                  }}
                  placeholder="비고 (선택)"
                  className="w-full h-[46px] rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-700"
                />
              </div>

              {/* 4) [성전 | 계좌] */}
              <div className="md:col-span-2">
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-300 h-[46px]">
                  {(["성전", "계좌"] as OfferingMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMiscMethod(m)}
                      className={`rounded-lg text-xs font-extrabold transition-all ${
                        miscMethod === m
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5) + 추가 */}
              <div className="md:col-span-1">
                <button
                  type="button"
                  onClick={() => commitMiscIncomeRow()}
                  disabled={miscAmount <= 0}
                  className="w-full h-[46px] inline-flex items-center justify-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-extrabold disabled:bg-slate-200 disabled:text-slate-400 transition-colors shadow-xs whitespace-nowrap px-2"
                >
                  <Plus className="w-4 h-4" />
                  추가
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>

      {/* 주보용 명단 복사 미리보기 */}
      {bulletinPreview && (
        <div className="rounded-2xl bg-slate-50 border border-slate-300 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">
              주보 편집용 헌금자 명단 (공동명의·성물 품목 포함 / 금액·기타수입
              자동 제외)
            </span>
            <button
              type="button"
              onClick={() => setBulletinPreview(null)}
              className="text-xs font-bold text-teal-800 hover:underline"
            >
              닫기
            </button>
          </div>
          <pre className="text-sm text-slate-800 bg-white rounded-xl p-3.5 border border-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
            {bulletinPreview}
          </pre>
        </div>
      )}

      {/* 3. 메인 2열 (75% : 25%): 왼쪽 전체 총 내역 표(실제 DB 동기화 인라인 수정) + 오른쪽 슬림 검산 카드 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-9 bg-white rounded-2xl border border-slate-300 shadow-sm overflow-visible min-w-0 max-w-full">
          {/* 표 상단 헤더 + 검색/필터 + 정렬 + 합계 (인라인 컨트롤 40px 통일) */}
          <div className="px-4 py-3 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 rounded-t-2xl">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 mr-0.5 tabular-nums whitespace-nowrap">
                전체 총 내역
              </h2>
              <div className="relative w-36">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="이름·비고 검색"
                  className={`${UI_TABLE_CTRL_INPUT} w-full pl-9 pr-2.5`}
                />
              </div>
              <select
                value={tableFilterCatId}
                onChange={(e) => setTableFilterCatId(e.target.value)}
                className={UI_TABLE_CTRL_SELECT}
              >
                <option value="all">항목 필터: 전체</option>
                {settings.offeringCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.isHidden ? " (숨김)" : ""}
                  </option>
                ))}
                {legacyCategoriesForDate.map((leg) => (
                  <option key={leg.id} value={leg.id}>
                    {leg.name}(구)
                  </option>
                ))}
              </select>
              {/* [항목순 | 입력순] 세그먼트 정렬 전환 (40px 통일) */}
              <div className={UI_TABLE_SEGMENT_GROUP}>
                <button
                  type="button"
                  onClick={() => setTableSortMode("category")}
                  className={`${UI_TABLE_SEGMENT_ITEM} ${
                    tableSortMode === "category"
                      ? "bg-white text-teal-800 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  항목순
                </button>
                <button
                  type="button"
                  onClick={() => setTableSortMode("latest")}
                  className={`${UI_TABLE_SEGMENT_ITEM} ${
                    tableSortMode === "latest"
                      ? "bg-white text-teal-800 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  입력순
                </button>
              </div>
              {methodFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setMethodFilter("all")}
                  className="h-[40px] inline-flex items-center gap-1 px-3 rounded-xl bg-sky-100 text-sky-900 border border-sky-300 text-[14px] font-semibold hover:bg-sky-200 transition-colors whitespace-nowrap"
                >
                  {methodFilter} 필터
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* 합산 금액 강조 박스 */}
            <div className="shrink-0 inline-flex items-baseline gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 tabular-nums whitespace-nowrap">
              <span className="text-xs font-semibold text-emerald-800/80">
                총 <strong className="text-emerald-900">{visibleRows.length}건</strong> ·
              </span>
              <strong className="text-xl leading-tight font-extrabold text-emerald-800 tabular-nums">
                {formatKRW(visibleSum)}
              </strong>
            </div>
          </div>

          {/* 모바일(md 미만): 가로 스크롤 없는 카드 리스트 (카드 탭 → 상세 수정 · 금액 탭 → 인라인 수정) */}
          <ul className="md:hidden divide-y divide-slate-200">
            {visibleRows.length === 0 ? (
              <li className="py-10 px-4 text-center text-sm text-slate-400">
                선택한 날짜에 입력된 내역이 없습니다. 위 입력창에서 바로 기록해
                보세요.
              </li>
            ) : (
              visibleRows.map((row) => {
                const cat = settings.offeringCategories.find(
                  (c) => c.id === row.categoryId
                );
                const rowKind = getOfferingCategoryKind(
                  cat ?? { id: row.categoryId, name: row.categoryName }
                );
                const pastel = getOfferingPastelStyle(
                  cat?.name ?? row.categoryName,
                  rowKind
                );
                const isNewHighlight = lastAddedId === row.id;
                const isEditingAmount =
                  editingCell?.id === row.id && editingCell.field === "amount";
                return (
                  <li
                    key={row.id}
                    className={`px-3 py-2 space-y-1 transition-colors duration-700 ${
                      isNewHighlight
                        ? "bg-teal-100/90 ring-2 ring-inset ring-teal-400/70"
                        : pastel.rowBg
                    }`}
                  >
                    {/* 1줄: 항목 배지 · 헌금자 · 성전/계좌 · ⋯ */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setEditingRecord(row)}
                        title="클릭하여 상세 수정"
                        className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                      >
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${pastel.selectCls}`}
                        >
                          {cat?.name ?? (row.categoryName?.trim() || "기타헌금")}
                        </span>
                        <span className="font-bold text-sm text-slate-900 truncate min-w-0">
                          {getOfferingDonorLabel(row, settings.offeringCategories) || (
                            <span className="font-normal text-slate-300">-</span>
                          )}
                        </span>
                        {/* 기타수입은 왼쪽 항목 배지에 이미 표시되므로 `기타` 배지 생략 */}
                        {rowKind !== "non_donation" && row.donorType === "external" ? (
                          <span className="shrink-0 whitespace-nowrap text-[11px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                            외부
                          </span>
                        ) : null}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextMethod: OfferingMethod =
                            row.method === "성전" ? "계좌" : "성전";
                          updateOffering(row.id, { method: nextMethod });
                          showToast(`'${nextMethod}'으로 변경되었습니다.`);
                        }}
                        title="탭하여 성전 ↔ 계좌 즉시 전환"
                        className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded-md text-xs font-bold border transition-colors ${
                          row.method === "계좌"
                            ? "bg-sky-50 text-sky-900 border-sky-200"
                            : "bg-slate-100 text-slate-800 border-slate-300"
                        }`}
                      >
                        {row.method}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRecord(row)}
                        title="상세 설정 · 특이사항 · 안전 삭제"
                        className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>

                    {/* 2줄: 비고 · 특이 배지 + 우측 굵은 금액(탭하면 인라인 수정) */}
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => setEditingRecord(row)}
                        className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1 text-left text-xs"
                      >
                        <span
                          className={
                            row.memo
                              ? "text-slate-700 break-words min-w-0"
                              : "text-slate-300"
                          }
                        >
                          {row.memo || "비고 없음"}
                        </span>
                        {row.reportHighlight && (
                          <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 shrink-0">
                            <Flag className="w-2.5 h-2.5" />
                            특이
                          </span>
                        )}
                      </button>
                      <div className="shrink-0 text-right">
                        {isEditingAmount ? (
                          <div
                            className="w-36"
                            onBlur={(e) => {
                              if (
                                !e.currentTarget.contains(
                                  e.relatedTarget as Node
                                )
                              ) {
                                saveInlineAmount(row, inlineAmount);
                              }
                            }}
                          >
                            <KoreanAmountInput
                              autoFocus
                              value={inlineAmount}
                              onChange={setInlineAmount}
                              onEnter={(parsed) => saveInlineAmount(row, parsed)}
                              onEscape={() => {
                                inlineAmountCommittedRef.current = true;
                                setEditingCell(null);
                              }}
                              showHint={false}
                              ariaLabel="헌금 금액 인라인 수정"
                              className="w-full rounded-lg border-2 border-teal-600 bg-white px-2 py-1 text-right font-extrabold text-sm text-slate-900"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startInlineEdit(row, "amount")}
                            title="탭하여 금액 바로 수정"
                            className="whitespace-nowrap rounded-lg px-1.5 py-0.5 hover:bg-slate-100 transition-colors"
                          >
                            {row.amount === 0 && rowKind === "sacred_item" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-bold">
                                헌물 (0원)
                              </span>
                            ) : (
                              <span className="tabular-nums whitespace-nowrap font-extrabold text-[15px] leading-6 text-slate-900">
                                {formatKRW(row.amount)}
                              </span>
                            )}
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
            <table className="w-full text-left border-collapse text-sm min-w-[680px]">
              <thead>
                <tr className="text-xs font-bold text-slate-700">
                  <th className="py-2 px-3 w-40 min-w-[144px] whitespace-nowrap">항목</th>
                  <th className="py-2 px-3 w-44 whitespace-nowrap">
                    헌금자 / 출처
                  </th>
                  <th className="py-2 px-2 w-16 text-center whitespace-nowrap">
                    구분
                  </th>
                  <th className="py-2 px-3 w-36 text-right whitespace-nowrap">
                    금액
                  </th>
                  <th className="py-2 px-3 min-w-[200px]">
                    비고 / 성물 품목
                  </th>
                  <th className="py-2 px-2 w-12 text-center whitespace-nowrap">
                    관리
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-sm text-slate-400"
                    >
                      선택한 날짜에 입력된 내역이 없습니다. 위 입력창에서 바로
                      기록해 보세요.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => {
                    const cat = settings.offeringCategories.find(
                      (c) => c.id === row.categoryId
                    );
                    const rowKind = getOfferingCategoryKind(
                      cat ?? { id: row.categoryId, name: row.categoryName }
                    );
                    const pastel = getOfferingPastelStyle(
                      cat?.name ?? row.categoryName,
                      rowKind
                    );
                    const isNewHighlight = lastAddedId === row.id;
                    const isEditingDonor =
                      editingCell?.id === row.id &&
                      editingCell.field === "donor";
                    const isEditingAmount =
                      editingCell?.id === row.id &&
                      editingCell.field === "amount";
                    const isEditingMemo =
                      editingCell?.id === row.id &&
                      editingCell.field === "memo";

                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors duration-700 ${
                          isNewHighlight
                            ? "bg-teal-100/90 ring-2 ring-inset ring-teal-400/70"
                            : pastel.rowBg
                        }`}
                      >
                        {/* 1) 항목 인라인 드롭다운 (기타수입 전환 시 영수증 성도연결 자동 해제) */}
                        <td className="py-1 px-3">
                          <OfferingCategoryCombo
                            valueId={row.categoryId}
                            label={cat?.name ?? `${row.categoryName?.trim() || "기타헌금"}(구)`}
                            badgeClassName={pastel.selectCls}
                            options={categoryComboOptions}
                            onPick={(nextId) => {
                              const nextCat = settings.offeringCategories.find(
                                (c) => c.id === nextId
                              );
                              if (!nextCat) return;
                              const nextKind = getOfferingCategoryKind(nextCat);
                              if (nextKind === "non_donation") {
                                updateOffering(row.id, {
                                  categoryId: nextCat.id,
                                  categoryName: nextCat.name,
                                  donorType: "anonymous",
                                  memberId: undefined,
                                  externalDonorId: undefined,
                                });
                              } else {
                                updateOffering(row.id, {
                                  categoryId: nextCat.id,
                                  categoryName: nextCat.name,
                                });
                              }
                              showToast(
                                `항목이 '${nextCat.name}'으로 변경되었습니다.`
                              );
                            }}
                          />
                        </td>

                        {/* 2) 헌금자 / 출처 인라인 수정 (↑/↓ 자동완성 + 실제 memberId·donorType 완벽 재연결) */}
                        <td className="py-1 px-3 relative">
                          {isEditingDonor ? (
                            <div className="relative">
                              <input
                                autoFocus
                                type="text"
                                value={inlineText}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setInlineText(v);
                                  setInlineSuggestIdx(0);
                                  setInlineSuggestOpen(
                                    rowKind !== "non_donation" &&
                                      v.trim().length > 0
                                  );
                                }}
                                onBlur={() => {
                                  setTimeout(() => {
                                    commitInlineDonorWithCandidate(row);
                                  }, 140);
                                }}
                                onKeyDown={(e) => {
                                  const showList =
                                    rowKind !== "non_donation" &&
                                    inlineSuggestOpen &&
                                    inlineText.trim().length > 0 &&
                                    inlineCandidates.length > 0;

                                  if (e.key === "ArrowDown" && showList) {
                                    e.preventDefault();
                                    setInlineSuggestIdx(
                                      (p) => (p + 1) % inlineCandidates.length
                                    );
                                    return;
                                  }
                                  if (e.key === "ArrowUp" && showList) {
                                    e.preventDefault();
                                    setInlineSuggestIdx(
                                      (p) =>
                                        (p - 1 + inlineCandidates.length) %
                                        inlineCandidates.length
                                    );
                                    return;
                                  }
                                  if (e.key === "Escape") {
                                    setInlineSuggestOpen(false);
                                    setEditingCell(null);
                                    return;
                                  }
                                  if (
                                    e.key === "Enter" &&
                                    !e.nativeEvent.isComposing
                                  ) {
                                    e.preventDefault();
                                    if (showList) {
                                      commitInlineDonorWithCandidate(
                                        row,
                                        inlineCandidates[inlineSuggestIdx]
                                      );
                                    } else {
                                      commitInlineDonorWithCandidate(row);
                                    }
                                  }
                                }}
                                className="w-full rounded-lg border-2 border-teal-600 bg-white px-2.5 py-1 text-sm font-bold text-slate-900 focus:outline-none"
                              />

                              {rowKind !== "non_donation" &&
                                inlineSuggestOpen &&
                                inlineText.trim().length > 0 &&
                                inlineCandidates.length > 0 && (
                                  <div className="absolute left-0 right-0 top-[36px] z-40 min-w-[210px] rounded-xl bg-white border border-slate-300 shadow-xl max-h-48 overflow-y-auto py-1">
                                    {inlineCandidates.map((cand, idx) => (
                                      <button
                                        key={cand.key}
                                        type="button"
                                        onMouseEnter={() =>
                                          setInlineSuggestIdx(idx)
                                        }
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          commitInlineDonorWithCandidate(
                                            row,
                                            cand
                                          );
                                        }}
                                        className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 ${
                                          idx === inlineSuggestIdx
                                            ? "bg-teal-50 text-teal-950 font-bold"
                                            : "hover:bg-slate-50 text-slate-800"
                                        }`}
                                      >
                                        <span className="font-bold text-slate-900">
                                          {cand.name}
                                        </span>
                                        <span className="text-[11px] text-slate-500 truncate">
                                          {cand.sub}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(row, "donor")}
                              title={
                                row.bulletinName &&
                                row.bulletinName !== row.donorName
                                  ? `클릭하여 수정 (대표 귀속: ${row.donorName})`
                                  : "클릭하여 헌금자(성도 자동완성 연동) 또는 출처 수정"
                              }
                              className="w-full text-left rounded-lg px-1.5 py-0.5 -mx-1.5 hover:bg-slate-100 transition-colors"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-900 whitespace-nowrap">
                                  {/* 상단 총액(주정헌금·교회학교) 무명 합산 행은 `무명` 대신 연한 `-` */}
                                  {getOfferingDonorLabel(row, settings.offeringCategories) || (
                                    <span className="font-normal text-slate-300">-</span>
                                  )}
                                </span>
                                {/* 기타수입은 `항목` 열에 이미 표시되므로 `기타` 배지 생략 */}
                                {rowKind !== "non_donation" && row.donorType === "external" ? (
                                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                                    외부
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          )}
                        </td>

                        {/* 3) 성전 / 계좌 2글자 컴팩트 배지 토글 */}
                        <td className="py-1 px-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              const nextMethod: OfferingMethod =
                                row.method === "성전" ? "계좌" : "성전";
                              updateOffering(row.id, { method: nextMethod });
                              showToast(`'${nextMethod}'으로 변경되었습니다.`);
                            }}
                            title="클릭하여 성전 ↔ 계좌 즉시 전환"
                            className={`px-2 py-0.5 rounded-md text-xs font-bold border transition-colors ${
                              row.method === "계좌"
                                ? "bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100"
                                : "bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200"
                            }`}
                          >
                            {row.method}
                          </button>
                        </td>

                        {/* 4) 금액 인라인 수정 (autoFocus + Enter 즉시 저장 + Esc 취소) */}
                        <td className="py-1 px-3 text-right whitespace-nowrap">
                          {isEditingAmount ? (
                            <div
                              onBlur={(e) => {
                                if (
                                  !e.currentTarget.contains(
                                    e.relatedTarget as Node
                                  )
                                ) {
                                  saveInlineAmount(row, inlineAmount);
                                }
                              }}
                            >
                              <KoreanAmountInput
                                autoFocus
                                value={inlineAmount}
                                onChange={setInlineAmount}
                                onEnter={(parsed) =>
                                  saveInlineAmount(row, parsed)
                                }
                                onEscape={() => {
                                  inlineAmountCommittedRef.current = true;
                                  setEditingCell(null);
                                }}
                                showHint={false}
                                ariaLabel="헌금 금액 인라인 수정"
                                className="w-full rounded-lg border-2 border-teal-600 bg-white px-2 py-1 text-right font-extrabold text-sm text-slate-900"
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(row, "amount")}
                              title="클릭하여 금액 바로 수정"
                              className="w-full text-right whitespace-nowrap rounded-lg px-2 py-0.5 -mx-2 hover:bg-slate-100 transition-colors"
                            >
                              {row.amount === 0 && rowKind === "sacred_item" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-bold">
                                  헌물 (0원)
                                </span>
                              ) : (
                                <span className="tabular-nums whitespace-nowrap font-extrabold text-[15px] leading-6 text-slate-900">
                                  {formatKRW(row.amount)}
                                </span>
                              )}
                            </button>
                          )}
                        </td>

                        {/* 5) 비고 / 성물 품목 (충분히 넓게 말줄임 없이 표시) */}
                        <td className="py-1 px-3">
                          {isEditingMemo ? (
                            <input
                              autoFocus
                              type="text"
                              value={inlineText}
                              onChange={(e) => setInlineText(e.target.value)}
                              onBlur={() => saveInlineMemo(row)}
                              onKeyDown={(e) => {
                                if (
                                  e.key === "Enter" &&
                                  !e.nativeEvent.isComposing
                                ) {
                                  e.preventDefault();
                                  saveInlineMemo(row);
                                } else if (e.key === "Escape") {
                                  setEditingCell(null);
                                }
                              }}
                              placeholder="비고 또는 성물 품목명"
                              className="w-full rounded-lg border-2 border-teal-600 bg-white px-2.5 py-1 text-xs text-slate-900 focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(row, "memo")}
                              title="클릭하여 비고 바로 수정"
                              className="w-full text-left rounded-lg px-1.5 py-0.5 -mx-1.5 hover:bg-slate-100 transition-colors flex flex-wrap items-center gap-1.5 text-xs leading-5"
                            >
                              <span
                                className={
                                  row.memo
                                    ? "text-slate-800 break-words"
                                    : "text-slate-300"
                                }
                              >
                                {row.memo || "비고 입력..."}
                              </span>
                              {row.reportHighlight && (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 shrink-0">
                                  <Flag className="w-2.5 h-2.5" />
                                  특이
                                </span>
                              )}
                            </button>
                          )}
                        </td>

                        {/* 6) 관리 (한 줄 컴팩트 폭) */}
                        <td className="py-1 px-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setEditingRecord(row)}
                            title="상세 설정 · 특이사항 · 안전 삭제"
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-300 rounded-b-2xl text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span className="hidden md:inline">
              표 안의 <strong>항목 · 헌금자(성도 자동연결) · 성전/계좌 · 금액 · 비고</strong>를
              클릭해 바로 수정·저장할 수 있습니다.
            </span>
            <span className="md:hidden">
              카드를 탭하면 상세 수정, <strong>금액</strong>을 탭하면 바로 수정됩니다.
            </span>
            <span>삭제 및 결산 특이사항은 행 우측 ⋯ 버튼</span>
          </div>
        </section>

        {/* 오른쪽 슬림 검산 사이드바 (25% = xl:col-span-3, 상단 중복 잔액 카드 제거) */}
        <aside className="xl:col-span-3 space-y-3.5 min-w-0 max-w-full">
          {/* 1. 성전 · 계좌 검산 + 주간 검산 완료 스위치 */}
          <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 whitespace-nowrap">
                성전 · 계좌 검산
              </h3>
              <span className="text-base 2xl:text-lg font-extrabold text-teal-800 tabular-nums whitespace-nowrap">
                {formatKRW(dateTotalSum)}
              </span>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() =>
                  setMethodFilter((prev) => (prev === "성전" ? "all" : "성전"))
                }
                title="클릭하여 성전 헌금 내역만 필터링 (다시 클릭하면 전체)"
                className={`w-full text-left rounded-xl px-3 py-2 cursor-pointer transition-all border space-y-0.5 ${
                  methodFilter === "성전"
                    ? "bg-slate-900 text-white border-slate-900 ring-2 ring-slate-900/20 shadow-xs"
                    : "bg-slate-50 border-slate-300 hover:bg-slate-100 hover:border-slate-400"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap">
                    <span
                      className={
                        methodFilter === "성전"
                          ? "text-slate-100"
                          : "text-slate-700"
                      }
                    >
                      성전 합계
                    </span>
                    <span
                      className={`tabular-nums font-normal ${
                        methodFilter === "성전"
                          ? "text-slate-300"
                          : "text-slate-400"
                      }`}
                    >
                      ({methodSummary.sanctuaryCount})
                    </span>
                  </span>
                  {methodFilter === "성전" && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/20 text-white leading-none whitespace-nowrap">
                      필터 적용
                    </span>
                  )}
                </div>
                <p
                  className={`text-sm tabular-nums font-extrabold whitespace-nowrap ${
                    methodFilter === "성전" ? "text-white" : "text-slate-900"
                  }`}
                >
                  {formatKRW(methodSummary.sanctuarySum)}
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setMethodFilter((prev) => (prev === "계좌" ? "all" : "계좌"))
                }
                title="클릭하여 계좌 헌금 내역만 필터링 (다시 클릭하면 전체)"
                className={`w-full text-left rounded-xl px-3 py-2 cursor-pointer transition-all border space-y-0.5 ${
                  methodFilter === "계좌"
                    ? "bg-sky-700 text-white border-sky-700 ring-2 ring-sky-600/25 shadow-xs"
                    : "bg-sky-50/70 border-sky-200 hover:bg-sky-100/70 hover:border-sky-300"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap">
                    <span
                      className={
                        methodFilter === "계좌" ? "text-white" : "text-sky-900"
                      }
                    >
                      계좌 합계
                    </span>
                    <span
                      className={`tabular-nums font-normal ${
                        methodFilter === "계좌"
                          ? "text-sky-200"
                          : "text-sky-600/80"
                      }`}
                    >
                      ({methodSummary.accountCount})
                    </span>
                  </span>
                  {methodFilter === "계좌" && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/20 text-white leading-none whitespace-nowrap">
                      필터 적용
                    </span>
                  )}
                </div>
                <p
                  className={`text-sm tabular-nums font-extrabold whitespace-nowrap ${
                    methodFilter === "계좌" ? "text-white" : "text-slate-900"
                  }`}
                >
                  {formatKRW(methodSummary.accountSum)}
                </p>
              </button>
            </div>

            {/* 주간 검산 완료 토글 버튼 */}
            <button
              type="button"
              onClick={() => {
                const willVerify = !verifiedTimestamp;
                toggleOfferingDateVerified(date);
                showToast(
                  willVerify
                    ? `${formatShortDate(date)} 주일 계수·검산이 완료 처리되었습니다.`
                    : `${formatShortDate(date)} 검산 완료 표시가 해제되었습니다.`
                );
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                verifiedTimestamp
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100/70"
                  : "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                {verifiedTimestamp ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                {verifiedTimestamp
                  ? `${formatShortDate(date)} 검산 완료`
                  : "이 주일 검산 완료 체크"}
              </span>
              {verifiedTimestamp && (
                <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                  {formatVerifiedTime(verifiedTimestamp)}
                </span>
              )}
            </button>
          </div>

          {/* 2. 항목별 합계 — 2단 계산 (헌금 수입 총계 + 기타수입 포함 전체 수입 총계) */}
          <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums">
                {formatShortDate(date)} 항목별 합계
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                총 {dateOfferings.length}건
              </span>
            </div>

            {/* 상단 구역: 헌금 항목 (입력 0건 항목 자동 숨김) */}
            <div className="space-y-1">
              <p className="text-[11px] font-bold text-slate-400 px-1">
                헌금 항목
              </p>
              {offeringSummaryRows.filter((r) => r.count > 0).length === 0 ? (
                <p className="text-xs text-slate-400 px-2 py-1.5">
                  입력된 헌금 항목이 없습니다.
                </p>
              ) : (
                <ul className="space-y-0.5 text-xs">
                  {offeringSummaryRows
                    .filter((r) => r.count > 0)
                    .map(({ category, isLegacy, count, sum }) => {
                      const isSelected =
                        !isLegacy &&
                        inputMode === "offering" &&
                        activeOfferingCat?.id === category.id;
                      const dotCls = getOfferingPastelStyle(
                        category.name,
                        getOfferingCategoryKind(category)
                      ).dotCls;

                      return (
                        <li key={category.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setSummaryList({ kind: "category", categoryId: category.id })
                            }
                            title={`${category.name} 명단 보기`}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg transition-colors ${
                              isSelected
                                ? "bg-teal-50 text-teal-950 font-bold ring-1 ring-teal-200"
                                : "hover:bg-slate-50 text-slate-700"
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${dotCls}`}
                              />
                              <span className="truncate">{category.name}</span>
                              <span className="text-slate-400 tabular-nums shrink-0">
                                ({count})
                              </span>
                              {(isLegacy || category.isHidden) && (
                                <span className="text-[10px] px-1 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                                  {isLegacy ? "구" : "숨김"}
                                </span>
                              )}
                            </span>
                            <span className="tabular-nums font-bold text-slate-900 shrink-0 whitespace-nowrap">
                              {formatKRW(sum)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                </ul>
              )}

              {/* 중간 강조 합계 행: 헌금 수입 총계 (클릭 → 헌금 명단) */}
              <button
                type="button"
                onClick={() => setSummaryList({ kind: "offering" })}
                title="헌금 수입 명단 보기"
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-teal-50/80 hover:bg-teal-100/80 border border-teal-200 text-xs font-extrabold text-teal-950 mt-1.5 transition-colors"
              >
                <span className="whitespace-nowrap">
                  헌금 수입 총계{" "}
                  <span className="font-semibold text-teal-700 tabular-nums">
                    ({offeringOnlyTotal.count})
                  </span>
                </span>
                <span className="tabular-nums whitespace-nowrap">
                  {formatKRW(offeringOnlyTotal.sum)}
                </span>
              </button>
            </div>

            {/* 하단 구역: 기타 수입 항목 (0건 숨김 · 2단 합계는 항상 유지) */}
            <div className="space-y-1 pt-2 border-t border-slate-200">
              {miscSummaryRows.filter((r) => r.count > 0).length > 0 && (
                <>
                  <p className="text-[11px] font-bold text-slate-400 px-1">
                    기타 수입 항목
                  </p>
                  <ul className="space-y-0.5 text-xs">
                    {miscSummaryRows
                      .filter((r) => r.count > 0)
                      .map(({ category, isLegacy, count, sum }) => {
                        const isSelected =
                          !isLegacy &&
                          inputMode === "misc" &&
                          activeMiscCat?.id === category.id;

                        return (
                          <li key={category.id}>
                            <button
                              type="button"
                              onClick={() =>
                                setSummaryList({ kind: "category", categoryId: category.id })
                              }
                              title={`${category.name} 명단 보기`}
                              className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg transition-colors ${
                                isSelected
                                  ? "bg-slate-100 text-slate-950 font-bold ring-1 ring-slate-300"
                                  : "hover:bg-slate-50 text-slate-700"
                              }`}
                            >
                              <span className="flex items-center gap-1.5 min-w-0">
                                <span className="w-2 h-2 rounded-full shrink-0 bg-slate-400" />
                                <span className="truncate">{category.name}</span>
                                <span className="text-slate-400 tabular-nums shrink-0">
                                  ({count})
                                </span>
                              </span>
                              <span className="tabular-nums font-bold text-slate-800 shrink-0 whitespace-nowrap">
                                {formatKRW(sum)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                  </ul>
                </>
              )}

              {/* 최종 강조 합계 행: 전체 수입 총계 */}
              <button
                type="button"
                onClick={() => setSummaryList({ kind: "all" })}
                title="헌금 + 기타수입 합계 · 전체 수입 명단 보기"
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold mt-1 transition-colors"
              >
                <span className="whitespace-nowrap shrink-0">
                  전체 수입 총계
                </span>
                <span className="tabular-nums text-[13px] 2xl:text-sm whitespace-nowrap shrink-0">
                  {formatKRW(dateTotalSum)}
                </span>
              </button>
            </div>
          </div>

          {/* 3. 최근 입력한 주 */}
          <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 space-y-2">
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-200">
              최근 입력한 주
            </h3>
            <ul className="space-y-1.5 text-xs">
              {recentWeeksSummary.map((wk) => {
                const isWkVerified = Boolean(verifiedOfferingDates[wk.date]);
                return (
                  <li key={wk.date}>
                    <button
                      type="button"
                      onClick={() => setDate(wk.date)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors tabular-nums ${
                        date === wk.date
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="font-bold inline-flex items-center gap-1 whitespace-nowrap">
                        {isWkVerified && (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              date === wk.date
                                ? "text-emerald-400"
                                : "text-emerald-600"
                            }`}
                          />
                        )}
                        {formatDotDate(wk.date)}{" "}
                        <span
                          className={
                            date === wk.date
                              ? "text-slate-300"
                              : "text-slate-400"
                          }
                        >
                          ({wk.count}건)
                        </span>
                      </span>
                      <span className="font-extrabold whitespace-nowrap">
                        {formatKRW(wk.sum)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </div>

      {/* 외부 헌금자 관리 모달 */}
      {isExternalModalOpen && (
        <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-5xl rounded-2xl bg-slate-100 shadow-2xl border border-slate-300 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-white px-5 py-3.5 border-b border-slate-300 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <BookUser className="w-5 h-5 text-teal-700" />
                <h2 className="text-base font-extrabold text-slate-900">
                  외부 헌금자 주소록 관리
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsExternalModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <ExternalDonorsTab />
            </div>
          </div>
        </div>
      )}

      {/* 상세 수정 · 2단계 안전 삭제 · 휴지통 · 계좌 CSV 매칭 모달 */}
      {summaryListView && (
        <OfferingSummaryListModal
          title={summaryListView.title}
          subtitle={summaryListView.subtitle}
          rows={summaryListView.rows}
          showCategory={summaryListView.showCategory}
          onClose={() => setSummaryList(null)}
        />
      )}
      <OfferingEditModal
        record={editingRecord}
        onClose={() => setEditingRecord(null)}
        onUpdated={() => showToast("수입 내역이 수정되었습니다.")}
        onDeleted={(reason) =>
          showToast(
            `내역이 삭제 기록(휴지통)으로 이동되었습니다. (${reason})`
          )
        }
      />

      <OfferingTrashModal
        isOpen={isTrashOpen}
        onClose={() => setIsTrashOpen(false)}
        onRestored={(name) => showToast(`${name} 내역이 복구되었습니다.`)}
      />

      <BankCsvImportModal
        isOpen={isCsvOpen}
        onClose={() => setIsCsvOpen(false)}
        onImported={(count) =>
          showToast(`계좌 입금 내역 ${count}건이 일괄 등록되었습니다.`)
        }
      />
    </div>
  );
}
