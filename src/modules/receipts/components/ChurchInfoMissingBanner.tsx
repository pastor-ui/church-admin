"use client";

import Link from "next/link";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { canAccessPath } from "@/modules/auth/permissions";
import { getMissingReceiptChurchInfo } from "../church-info-check";

/** 기부금 영수증 필수 교회 정보(고유번호·대표자·소재지·직인)가 비어 있을 때만 보이는 안내 */
export function ChurchInfoMissingBanner() {
  const { settings, access } = useChurchStore();
  const missing = getMissingReceiptChurchInfo(settings);
  if (missing.length === 0) return null;

  const onlySeal = missing.length === 1 && missing[0] === "직인";
  const canOpenSettings = canAccessPath(access.roles, "/settings");

  return (
    <div
      role="status"
      className="no-print rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-2.5">
        <TriangleAlert className="w-5 h-5 mt-0.5 text-amber-600 shrink-0" />
        <div className="text-sm text-amber-950 break-keep">
          <p className="font-bold">
            영수증 발급 전 [교회 설정 &gt; 교회 정보]에서 교회 법정 정보와 직인을 먼저 입력해
            주세요
          </p>
          <p className="mt-0.5 text-[13px] text-amber-900">
            아직 비어 있는 항목: {missing.join(", ")}
            {!canOpenSettings && " (교회 설정은 담임목사 계정에서 입력할 수 있습니다)"}
          </p>
        </div>
      </div>
      {canOpenSettings && (
        <Link
          href={onlySeal ? "/settings?tab=seal" : "/settings?tab=info"}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold whitespace-nowrap shrink-0"
        >
          교회 설정으로 이동
          <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
