"use client";

import React, { useState } from "react";
import { useChurchStore } from "@/lib/mock-store";
import type { OfferingCategoryItem } from "../../types";
import { moveItem } from "../FinanceItemControls";
import {
  OrderToggle,
  OrgCard,
  OrgList,
  ShowHiddenToggle,
  useOrgList,
} from "../org/OrgListControls";
import { IncomeItemRow } from "./IncomeItemRow";
import { useItemUsage } from "./use-item-usage";

export interface IncomeItemGroup {
  key: string;
  /** 묶음이 하나뿐이면 제목 없이 목록만 */
  label?: string;
  hint?: string;
  items: OfferingCategoryItem[];
}

/** 헌금 항목 · 기타 수입 항목 카드의 공통 틀 — 순서 변경 · 숨김 표시 · 한 줄 목록 · 아래 추가 칸 */
export function IncomeItemsCard({
  icon,
  iconClassName,
  title,
  description,
  isDonation,
  groups,
  onNotice,
  children,
}: {
  icon: React.ReactNode;
  iconClassName: string;
  title: string;
  description: string;
  isDonation: boolean;
  groups: IncomeItemGroup[];
  onNotice: (msg: string) => void;
  /** 새 항목 추가 칸 */
  children: React.ReactNode;
}) {
  const { reorderOfferingCategories } = useChurchStore();
  const usageOf = useItemUsage("offering");
  const { editingId, setEditingId, ordering, toggleOrdering, listRef, markMoved } =
    useOrgList<HTMLDivElement>();
  const [showHidden, setShowHidden] = useState(false);

  const hiddenCount = groups.reduce((n, g) => n + g.items.filter((c) => c.isHidden).length, 0);

  const hasHiddenToggle = hiddenCount > 0 || showHidden;

  /** 숨겨 둔 항목을 건너뛰고, 화면에 보이는 앞·뒤 항목 자리로 이동 */
  const move = (
    items: OfferingCategoryItem[],
    item: OfferingCategoryItem,
    target: OfferingCategoryItem | undefined
  ) => {
    if (!target) return;
    const next = moveItem(items, items.indexOf(item), items.indexOf(target));
    if (!next) return;
    reorderOfferingCategories(next.map((c) => c.id));
    markMoved(item.id);
  };

  return (
    <OrgCard
      icon={icon}
      iconClassName={iconClassName}
      title={title}
      description={description}
      stacked={hasHiddenToggle}
      tools={
        <>
          {hasHiddenToggle && (
            <ShowHiddenToggle checked={showHidden} onChange={setShowHidden} count={hiddenCount} />
          )}
          <OrderToggle ordering={ordering} onToggle={toggleOrdering} />
        </>
      }
    >
      <div ref={listRef} className="space-y-4">
        {groups.map((grp) => {
          const visible = grp.items.filter((c) => showHidden || !c.isHidden);
          if (grp.label && visible.length === 0) return null;
          return (
            <div key={grp.key} className="space-y-1.5">
              {grp.label && (
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 px-0.5">
                  <h3 className="text-xs font-bold text-slate-700">
                    {grp.label}{" "}
                    <span className="font-semibold text-slate-500 tabular-nums">
                      ({grp.items.filter((c) => !c.isHidden).length})
                    </span>
                  </h3>
                  <span className="text-xs text-slate-500">{grp.hint}</span>
                </div>
              )}
              <OrgList emptyText={visible.length === 0 && "사용 중인 항목이 없습니다."}>
                {visible.map((cat, idx) => (
                  <IncomeItemRow
                    key={cat.id}
                    cat={cat}
                    isDonation={isDonation}
                    index={idx}
                    count={visible.length}
                    ordering={ordering}
                    editing={editingId === cat.id}
                    usage={usageOf(cat.id)}
                    onMove={(to) => move(grp.items, cat, visible[to])}
                    onEdit={() => setEditingId(cat.id)}
                    onClose={() => setEditingId(null)}
                    onNotice={onNotice}
                  />
                ))}
              </OrgList>
            </div>
          );
        })}
      </div>
      {children}
    </OrgCard>
  );
}
