"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Award, RefreshCw, Stamp } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { kstDateOf, kstTodayISO } from "@/lib/church-week";
import { MemberSearchBox } from "@/modules/members/components/MemberSearchBox";
import type { CertificateScope } from "../certificate-generator";
import type { YoramBibleFinisher } from "../types";
import { loadBibleFinishers } from "../yoram-api";

// 인증서 글꼴 목록이 길어서, 창을 열 때 따로 받습니다
const CertificateModal = dynamic(
  () => import("./CertificateModal").then((m) => m.CertificateModal),
  { ssr: false }
);

const SCOPES: { scope: CertificateScope; label: string }[] = [
  { scope: "OT", label: "구약" },
  { scope: "NT", label: "신약" },
  { scope: "ALL", label: "성경 전체" },
];

/** 인증서가 처음 생긴 해. 그 전 기록은 없습니다 */
const FIRST_YEAR = 2026;

interface Recipient {
  id: string;
  name: string;
  role: string;
}

/** 그 범위를 다 읽은 날. 덜 읽었으면 null */
function doneAt(f: YoramBibleFinisher, scope: CertificateScope): string | null {
  if (scope === "OT") return f.ot_done_at;
  if (scope === "NT") return f.nt_done_at;
  if (!f.ot_done_at || !f.nt_done_at) return null;
  return f.ot_done_at > f.nt_done_at ? f.ot_done_at : f.nt_done_at;
}

/** 성경을 다 읽은 성도의 인증서를 목사님이 인쇄하는 화면 (교회 설정 > 요람 앱 관리) */
export function YoramCertificateSection({ startYear }: { startYear: number }) {
  const { dataMode, members, cellGroups, settings, updateSettings } =
    useChurchStore();
  const thisYear = Number(kstTodayISO().slice(0, 4));
  const [year, setYear] = useState(Math.max(startYear, thisYear));
  const [finishers, setFinishers] = useState<YoramBibleFinisher[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Recipient | null>(null);
  const [target, setTarget] = useState<{
    recipient: Recipient;
    scope: CertificateScope;
  } | null>(null);

  const load = useCallback(async () => {
    setFinishers(null);
    setLoadError("");
    try {
      setFinishers(await loadBibleFinishers(dataMode, year));
    } catch (e) {
      setFinishers([]);
      setLoadError(
        `완독 명단을 불러오지 못했습니다. ${e instanceof Error ? e.message : ""}`.trim()
      );
    }
  }, [dataMode, year]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => {
    const byId = new Map(members.map((m) => [m.id, m]));
    return (finishers ?? [])
      .flatMap((finisher) => {
        const member = byId.get(finisher.member_id);
        return member ? [{ finisher, member }] : [];
      })
      .sort((a, b) => a.member.name.localeCompare(b.member.name, "ko"));
  }, [finishers, members]);

  const lastYear = Math.max(startYear, thisYear);
  const years = Array.from(
    { length: lastYear - FIRST_YEAR + 1 },
    (_, i) => lastYear - i
  );
  const hasSeal = Boolean(settings.sealImageDataUrl);
  const sealOnPhone = settings.certificateSealOnPhone === true;

  return (
    <div className="space-y-5">
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-amber-50 text-amber-700">
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">
                9. 완독 인증서 인쇄
              </h3>
              <p className="text-xs text-slate-500 break-keep">
                요람에서 구약이나 신약을 다 읽은 성도가 여기에 나옵니다. 범위를
                누르면 A4로 인쇄하거나 사진으로 저장할 수 있습니다.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <select
              aria-label="읽은 해"
              value={year}
              onChange={(e) => {
                setYear(Number(e.target.value));
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void load()}
              aria-label="완독 명단 새로고침"
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {loadError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 break-keep">
            {loadError}
          </p>
        ) : finishers === null ? (
          <p className="px-1 text-sm text-slate-500">확인하는 중…</p>
        ) : rows.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 break-keep">
            {year}년에 구약이나 신약을 다 읽은 성도가 아직 없습니다.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 max-h-[26rem] overflow-y-auto">
            {rows.map(({ finisher, member }) => (
              <li
                key={member.id}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
              >
                <p className="text-sm font-bold text-slate-900">
                  {member.name}
                  <span className="ml-1.5 text-xs font-normal text-slate-500">
                    {member.role}
                  </span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SCOPES.map(({ scope, label }) => {
                    const at = doneAt(finisher, scope);
                    return (
                      at && (
                        <ScopeButton
                          key={scope}
                          label={label}
                          note={kstDateOf(at).slice(5).replace("-", ".")}
                          onClick={() =>
                            setTarget({ recipient: member, scope })
                          }
                        />
                      )
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
          <p className="text-sm font-semibold text-slate-800 break-keep">
            요람 대신 종이 성경으로 다 읽은 성도에게도 만들어 드릴 수 있습니다
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <MemberSearchBox
              value={query}
              onChange={(next) => {
                setQuery(next);
                setPicked(null);
              }}
              members={members}
              cellGroups={cellGroups}
              suggest={picked === null}
              onPick={(m) => {
                setPicked(m);
                setQuery(`${m.name} ${m.role}`);
              }}
            />
            {picked && (
              <div className="flex flex-wrap gap-1.5">
                {SCOPES.map(({ scope, label }) => (
                  <ScopeButton
                    key={scope}
                    label={label}
                    onClick={() => setTarget({ recipient: picked, scope })}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-rose-50 text-rose-600">
            <Stamp className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-2">
            <h3 className="text-base font-bold text-slate-900">10. 교회 직인</h3>
            <p className="text-sm text-slate-600 leading-relaxed break-keep">
              {hasSeal
                ? "이 화면에서 인쇄하는 인증서에는 등록된 직인이 찍힙니다. 성도가 휴대폰으로 받는 인증서에는 기본으로 넣지 않습니다. 사진 속 직인은 누구나 오려 쓸 수 있고, 기부금 영수증에 찍는 직인과 같은 그림이기 때문입니다."
                : "교회 설정의 직인 · 증빙 서류에 직인을 등록하면 이 화면에서 인쇄하는 인증서에 함께 찍힙니다."}
            </p>
            {hasSeal && (
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sealOnPhone}
                  onChange={(e) =>
                    updateSettings({ certificateSealOnPhone: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-teal-700"
                />
                휴대폰 인증서에도 직인 넣기
              </label>
            )}
          </div>
        </div>
      </section>

      {target && (
        <CertificateModal
          name={target.recipient.name}
          role={target.recipient.role}
          scope={target.scope}
          year={year}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}

function ScopeButton({
  label,
  note,
  onClick,
}: {
  label: string;
  note?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 text-sm font-semibold text-teal-800 hover:bg-teal-100 whitespace-nowrap"
    >
      {label}
      {note && (
        <span className="text-xs font-normal text-teal-700/80 tabular-nums">
          {note}
        </span>
      )}
    </button>
  );
}
