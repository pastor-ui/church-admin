"use client";

import React from "react";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { findNavItem, ZONE_STYLES } from "./nav-config";

/**
 * 모든 메뉴 화면 공통 상단 대제목
 *  - 글자 크기·굵기·줄 높이를 한 곳에서 고정해 화면마다 똑같이 보이게 합니다.
 *  - 제목 왼쪽에 해당 메뉴의 아이콘을 구역 색(교적 청록 · 재정 호박)으로 함께 표시합니다.
 */
export function PageTitle({
  href,
  title,
  eyebrow,
  titleAside,
  subtitle,
  className = "",
}: {
  /** 메뉴 경로 (아이콘·구역 색·기본 제목을 메뉴 정의에서 가져옴) */
  href: string;
  /** 메뉴 이름과 다르게 표시할 때만 지정 */
  title?: string;
  /** 제목 위 작은 머리글 (예: 교적부 명칭, 기준 주일) */
  eyebrow?: React.ReactNode;
  /** 제목 바로 오른편 같은 줄에 붙는 작은 요소 (예: 기준 주일 배지) */
  titleAside?: React.ReactNode;
  subtitle?: React.ReactNode;
  className?: string;
}) {
  const tx = useLabelText();
  const item = findNavItem(href);
  const Icon = item?.icon;
  const zone = ZONE_STYLES[item?.section ?? "home"];
  return (
    <div className={`min-w-0 ${className}`}>
      {eyebrow && <div className="mb-1.5">{eyebrow}</div>}
      <div
        className={
          titleAside
            ? "flex flex-wrap items-center gap-x-3 gap-y-1.5 min-h-10"
            : "flex items-center gap-2.5 h-10"
        }
      >
        <div className={titleAside ? "flex items-center gap-2.5 h-10 min-w-0" : "contents"}>
        {Icon && (
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${zone.titleBadge}`}
            aria-hidden
          >
            <Icon className="w-[22px] h-[22px]" />
          </span>
        )}
        <h1 className="text-2xl leading-10 font-bold text-slate-900 tracking-tight truncate">
          {title ?? tx(item?.label ?? "")}
        </h1>
        </div>
        {titleAside}
      </div>
      {subtitle && (
        <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">{subtitle}</p>
      )}
    </div>
  );
}
