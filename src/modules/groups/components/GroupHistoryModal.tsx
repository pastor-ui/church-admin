"use client";

import React, { useEffect, useState } from "react";
import { X, History, Users, Calendar } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { getSafeCellGroupStyle } from "../index";
import { useLabelText } from "@/modules/settings/use-church-labels";

interface GroupHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GroupHistoryModal({ isOpen, onClose }: GroupHistoryModalProps) {
  const tx = useLabelText();
  const { groupSnapshots } = useChurchStore();
  const sortedSnapshots = [...groupSnapshots].sort((a, b) => b.year - a.year);
  const [selectedYear, setSelectedYear] = useState<number>(
    sortedSnapshots[0]?.year ?? 2025
  );

  useEffect(() => {
    if (isOpen && sortedSnapshots.length > 0) {
      if (!sortedSnapshots.some((s) => s.year === selectedYear)) {
        setSelectedYear(sortedSnapshots[0].year);
      }
    }
  }, [isOpen, sortedSnapshots, selectedYear]);

  if (!isOpen) return null;

  const activeSnapshot =
    sortedSnapshots.find((s) => s.year === selectedYear) ?? sortedSnapshots[0];

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-3xl rounded-2xl bg-slate-50 shadow-xl border border-slate-300 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-white flex items-center justify-between px-5 py-4 border-b border-slate-300 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {tx("지난 목장 기록 (연도별 편성표)")}
              </h2>
              <p className="text-xs text-slate-500">
                {tx("연도별로 저장된 목장명, 리더, 소속 목원 스냅샷을 열람합니다")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Year Tabs */}
        {sortedSnapshots.length === 0 ? (
          <div className="p-12 text-center space-y-2 bg-white">
            <History className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              {tx("저장된 연도별 목장 기록이 없습니다")}
            </p>
            <p className="text-xs text-slate-400">
              {tx("교회 설정 > 목장 관리에서 '연도별 목장 기록 저장(스냅샷)'을 눌러 기록을 남겨보세요.")}
            </p>
          </div>
        ) : (
          <>
            <div className="bg-white px-5 py-3 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {sortedSnapshots.map((snap) => (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => setSelectedYear(snap.year)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      activeSnapshot?.year === snap.year
                        ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                        : "bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    {snap.year}{tx("년 목장 편성")}
                  </button>
                ))}
              </div>
              {activeSnapshot && (
                <span className="inline-flex items-center gap-1 text-[13px] text-slate-500">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  기록일 {activeSnapshot.savedAt}
                </span>
              )}
            </div>

            {/* Snapshot Group Cards */}
            <div className="flex-1 overflow-y-auto p-5">
              {activeSnapshot && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeSnapshot.groups.map((grp) => {
                    const style = getSafeCellGroupStyle(grp.color);
                    return (
                      <div
                        key={grp.groupId + grp.groupName}
                        className={`bg-white rounded-2xl border ${style.border} shadow-2xs p-4 space-y-3`}
                      >
                        <div className="flex items-center justify-between pb-2.5 border-b border-slate-300">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${style.dot}`}
                            />
                            <h3 className="text-sm font-bold text-slate-900">
                              {grp.groupName}
                            </h3>
                            {grp.isNewcomerTeam && (
                              <span className="text-[12px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                섬김이
                              </span>
                            )}
                            <span className="text-xs text-slate-500">
                              {tx("리더 ")}{grp.leaderName || "-"}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            <Users className="w-3 h-3" />
                            {grp.memberNames.length}명
                          </span>
                        </div>

                        {grp.memberNames.length === 0 ? (
                          <p className="text-xs text-slate-400 py-2">
                            {tx("소속 목원 기록 없음")}
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {grp.memberNames.map((name, i) => (
                              <span
                                key={`${name}-${i}`}
                                className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${style.bg} ${style.text} ${style.border}`}
                              >
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
