"use client";

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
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
import { ExpenseItemRow } from "./finance/ExpenseItemRow";
import { getKeepReason, useItemUsage } from "./finance/use-item-usage";
import { MoveButtons, moveItem, parseKeywords } from "./FinanceItemControls";
import {
  OrderToggle,
  RowActionSlot,
  ShowHiddenToggle,
  TOOL_CLASS,
  useOrgList,
} from "./org/OrgListControls";
import type { ExpenseCategoryItem, ExpenseTaxType } from "../types";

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

/** 재정 · 예산 설정 > 지출 항목 관리 — 대분류 접기/펼치기 · 검색 · 순서 변경 모드
 *  - 중분류 한 줄과 수정 패널은 finance/ExpenseItemRow */
export function ExpenseCategoryPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const {
    settings,
    addExpenseCategory,
    reorderExpenseCategories,
    reorderExpenseGroups,
    renameExpenseGroup,
    deleteExpenseGroup,
  } = useChurchStore();

  // 펼친 대분류 (기본은 모두 접힘)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [query, setQuery] = useState("");
  const q = compact(query);

  // Hierarchical Expense Groups
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupFirstItem, setNewGroupFirstItem] = useState("");
  const [editingGroup, setEditingGroup] = useState<string | null>(null);
  const [editingGroupDraft, setEditingGroupDraft] = useState("");
  // 한 줄 수정 · 순서 변경 모드 (켰을 때만 ▲▼) · 방금 옮긴 줄 강조 (`group:이름` | `item:ID`)
  const { editingId, setEditingId, ordering, toggleOrdering, listRef, markMoved } =
    useOrgList<HTMLDivElement>();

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

  /** 기록·예산·휴지통·고정 지출 어디에든 쓰인 항목은 삭제하지 않고 숨김으로 관리 */
  const usageOf = useItemUsage("expense");
  const isExpenseCatInUse = (id: string) => getKeepReason(usageOf(id)) !== null;

  const moveGroup = (from: number, to: number) => {
    const next = moveItem(expenseGroups.map((g) => g.groupName), from, to);
    if (!next) return;
    reorderExpenseGroups(next);
    markMoved(`group:${expenseGroups[from].groupName}`);
  };
  const moveSub = (items: { id: string }[], from: number, to: number) => {
    const next = moveItem(items.map((i) => i.id), from, to);
    if (!next) return;
    reorderExpenseCategories(next);
    markMoved(`item:${items[from].id}`);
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
              className="w-full h-9 rounded-xl border border-slate-300 bg-white pl-9 pr-9 text-sm [&::-webkit-search-cancel-button]:hidden"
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
          <ShowHiddenToggle checked={showHidden} onChange={setShowHidden} count={totalHidden} />
          <button
            type="button"
            onClick={(e) => {
              keepInPlace(e.currentTarget);
              setOpenGroups(
                allOpen ? new Set() : new Set(expenseGroups.map((g) => g.groupName))
              );
            }}
            disabled={q !== ""}
            className={`${TOOL_CLASS} border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700`}
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${allOpen ? "rotate-180" : ""}`} />
            {allOpen ? "모두 접기" : "모두 펼치기"}
          </button>
          <OrderToggle ordering={ordering} onToggle={toggleOrdering} disabled={q !== ""} />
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
                <div data-move-row={`group:${grp.groupName}`} className={`px-3 sm:px-4 py-2 min-h-[52px] rounded-tl-xl rounded-tr-[15px] ${tint.header} ${
                    open ? "border-b border-slate-300" : "rounded-bl-xl rounded-br-[15px]"
                  } flex flex-wrap items-center justify-between gap-2`}>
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
                      className="flex basis-full sm:basis-0 sm:grow items-center gap-2 min-w-0 py-1 text-left"
                    >
                      <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${tint.dot}`} />
                      <span className={`text-base font-extrabold ${tint.text}`}>
                        {grp.groupName}
                      </span>
                      <span className={`text-[13px] font-semibold whitespace-nowrap px-2 py-0.5 rounded-full ${tint.chip}`}>
                        사용 {grp.activeCount}개
                        {grp.hiddenCount > 0 ? ` · 숨김 ${grp.hiddenCount}개` : ""}
                      </span>
                    </button>
                  )}

                  {!isRenaming && (
                    <div className="flex items-center gap-1 ml-auto">
                      <RowActionSlot wide>
                        {showArrows ? (
                          <MoveButtons
                            label={`${grp.groupName} 대분류`}
                            index={groupIdx}
                            count={expenseGroups.length}
                            onMove={(to) => moveGroup(groupIdx, to)}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGroup(grp.groupName);
                              setEditingGroupDraft(grp.groupName);
                            }}
                            className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-600 whitespace-nowrap hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            대분류명 수정
                          </button>
                        )}
                      </RowActionSlot>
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
                            className="h-8 px-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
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
                          className="inline-flex items-center justify-center gap-1 h-8 min-w-[76px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-50"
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
                <div className="[&>:last-child]:rounded-bl-xl [&>:last-child]:rounded-br-[15px]">
                  <ul className="divide-y divide-slate-200">
                    {grp.visible.map((item, visibleIdx) => (
                      <ExpenseItemRow
                        key={item.id}
                        item={item}
                        index={visibleIdx}
                        count={grp.visible.length}
                        ordering={showArrows}
                        editing={editingId === item.id}
                        groupNames={expenseGroups.map((g) => g.groupName)}
                        usage={usageOf(item.id)}
                        // 숨겨 둔 항목을 건너뛰고, 화면에 보이는 앞·뒤 항목 자리로 이동
                        onMove={(toVisible) =>
                          moveSub(
                            grp.items,
                            grp.items.indexOf(item),
                            grp.items.indexOf(grp.visible[toVisible])
                          )
                        }
                        onEdit={() => setEditingId(item.id)}
                        onClose={() => setEditingId(null)}
                        onMoved={(to) => setOpenGroups((prev) => new Set(prev).add(to))}
                        onNotice={onNotice}
                      />
                    ))}
                  </ul>

                  {q === "" && !showHidden && grp.hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowHidden(true)}
                      className="block w-full border-t border-slate-200 px-4 py-2 text-left text-xs font-semibold text-slate-500 hover:bg-slate-50"
                    >
                      숨김 항목 {grp.hiddenCount}개 보기
                    </button>
                  )}

                  {/* 이 대분류에 새 중분류 추가 */}
                  {q === "" && (
                  <div className="flex flex-wrap gap-2 border-t border-slate-200 px-4 py-3 bg-slate-100/70">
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

    </>
  );
}
