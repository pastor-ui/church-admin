import React from "react";

/**
 * 범용 교회 아이콘 — 십자가를 세운 단정한 예배당 (public/icon.svg 와 같은 도형)
 * 크기는 className(w-·h-)으로 지정합니다.
 */
export function ChurchLogo({
  className = "w-9 h-9",
  title = "교회",
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      role="img"
      aria-label={title}
      className={`shrink-0 ${className}`}
    >
      <rect width="64" height="64" rx="15" fill="#0F766E" />
      {/* 십자가 */}
      <path d="M30.5 9h3v4h4v3h-4v7h-3v-7h-4v-3h4z" fill="#FFFFFF" />
      {/* 양쪽 날개 */}
      <path d="M11 38.5 22 33v20H11zM53 38.5 42 33v20H53z" fill="#99F6E4" />
      {/* 예배당 본채 */}
      <path d="M32 21 45 32v21H19V32z" fill="#FFFFFF" />
      {/* 둥근 창 · 문 */}
      <circle cx="32" cy="33" r="3" fill="#0F766E" />
      <path d="M27.5 53v-8.5a4.5 4.5 0 0 1 9 0V53z" fill="#0F766E" />
    </svg>
  );
}
