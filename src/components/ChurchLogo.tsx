import React from "react";

/**
 * 기본 로고 「모퉁잇돌」 — 차곡차곡 쌓은 돌 기초 위에 세운 십자가
 * (엡 2:20, 벧전 2:5). 교회 이름이나 고유 표식이 없는 범용 도안이며
 * public/icon.svg · 앱 아이콘 PNG 와 같은 도형입니다.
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
      {/* 아랫줄 돌 */}
      <rect x="12" y="54" width="12" height="8" rx="2.2" fill="#5EEAD4" />
      <rect x="26" y="54" width="12" height="8" rx="2.2" fill="#99F6E4" />
      <rect x="40" y="54" width="12" height="8" rx="2.2" fill="#5EEAD4" />
      {/* 윗줄 돌 */}
      <rect x="19" y="44" width="12" height="8" rx="2.2" fill="#99F6E4" />
      <rect x="33" y="44" width="12" height="8" rx="2.2" fill="#CCFBF1" />
      {/* 십자가 */}
      <rect x="29" y="12.5" width="6" height="31" rx="2" fill="#FFFFFF" />
      <rect x="20" y="19.5" width="24" height="6" rx="2" fill="#FFFFFF" />
    </svg>
  );
}
