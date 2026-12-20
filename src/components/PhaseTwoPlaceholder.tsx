import React from "react";
import Link from "next/link";
import { Sparkles, ArrowLeft, Layers, CheckCircle2 } from "lucide-react";

interface PhaseTwoPlaceholderProps {
  title: string;
  subtitle: string;
  modulePaths: string[];
  plannedFeatures: { name: string; description: string }[];
}

export function PhaseTwoPlaceholder({
  title,
  subtitle,
  modulePaths,
  plannedFeatures,
}: PhaseTwoPlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold border border-blue-200/70 mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            3단계에서 구현 예정
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {title}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2 rounded-xl bg-white border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
        >
          <ArrowLeft className="w-4 h-4" />
          대시보드로 돌아가기
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4 p-4 rounded-xl bg-slate-50 border border-slate-300">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              레고 블록 모듈 뼈대가 이미 준비되어 있습니다
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
              현재 2단계까지 핵심 목회·교적·출석·설정 기능이 완성되었습니다.
              3단계 통합 재정 개발 시 아래 독립 모듈 폴더와 설정에 등록한
              헌금·지출 항목, 교회 직인 정보를 바로 연결해 확장합니다.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {modulePaths.map((p) => (
                <code
                  key={p}
                  className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 tabular-nums"
                >
                  {p}
                </code>
              ))}
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            3단계 구현 예정 기능
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {plannedFeatures.map((feat) => (
              <div
                key={feat.name}
                className="flex items-start gap-3 p-4 rounded-xl border border-slate-300 bg-white hover:border-blue-200 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {feat.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {feat.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
