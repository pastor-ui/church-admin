"use client";

import React, { useMemo, useState } from "react";
import { X, Printer, Download, Phone, Crown } from "lucide-react";
import { formatDotDate, formatShortDate, getTodayISO, useChurchStore } from "@/lib/mock-store";
import { getSafeCellGroupStyle, isNewcomerTeamGroup } from "@/modules/groups";
import { formatPhoneDisplay } from "@/lib/phone-format";
import { UI_TOOLBAR_BTN, UI_TOOLBAR_ICON } from "@/lib/ui-tokens";
import { getRegistryName } from "@/modules/settings/types";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { formatMemberRole } from "../roles";

interface EmergencyDirectoryPanelProps {
  mode?: "modal" | "page";
  onClose?: () => void;
}

interface EmergencyDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function EmergencyDirectoryPanel({
  mode = "page",
  onClose,
}: EmergencyDirectoryPanelProps) {
  const tx = useLabelText();
  const { members, cellGroups, settings } = useChurchStore();
  const [includeBirthday, setIncludeBirthday] = useState(false);
  const [includeAddress, setIncludeAddress] = useState(false);
  const [includeNewcomers, setIncludeNewcomers] = useState(true);

  const groupedDirectory = useMemo(() => {
    const groups = cellGroups.map((cg) => {
      const groupMembers = members
        .filter((m) => m.status === "출석" && m.cellGroupId === cg.id)
        .sort((a, b) => {
          const aIsLeader = a.name === cg.leaderName ? -1 : 0;
          const bIsLeader = b.name === cg.leaderName ? -1 : 0;
          if (aIsLeader !== bIsLeader) return aIsLeader - bIsLeader;
          return a.name.localeCompare(b.name, "ko");
        });
      return {
        id: cg.id,
        name: cg.name,
        leaderName: cg.leaderName,
        color: cg.color,
        members: groupMembers,
      };
    });

    if (includeNewcomers) {
      const newcomers = members
        .filter(
          (m) => m.status === "새가족" && m.newcomerStage !== "보류·중단"
        )
        .sort((a, b) => a.name.localeCompare(b.name, "ko"));
      const newcomerTeam = cellGroups.find((g) => isNewcomerTeamGroup(g));
      if (newcomers.length > 0) {
        groups.push({
          id: "dir-newcomers",
          name: "새가족 (진행중)",
          leaderName: newcomerTeam ? `${newcomerTeam.name} 섬김` : "",
          color: "emerald",
          members: newcomers,
        });
      }
    }

    return groups;
  }, [cellGroups, members, includeNewcomers]);

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    if (mode === "modal") {
      document.body.classList.add("printing-directory");
      const cleanup = () => {
        document.body.classList.remove("printing-directory");
        window.removeEventListener("afterprint", cleanup);
      };
      window.addEventListener("afterprint", cleanup);
      window.print();
      setTimeout(cleanup, 1500);
    } else {
      window.print();
    }
  };

  const handleExportCsv = () => {
    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const headers = [tx("소속 목장"), "구분", "이름", "직분", "연락처"];
    if (includeBirthday) headers.push("생년월일");
    if (includeAddress) headers.push("집주소");

    const lines = [headers.map(esc).join(",")];
    for (const grp of groupedDirectory) {
      for (const m of grp.members) {
        const isLeader = m.name === grp.leaderName;
        const row = [
          grp.name,
          isLeader ? tx("목장 리더") : tx("목원"),
          m.name,
          formatMemberRole(m),
          m.phone || "-",
        ];
        if (includeBirthday) {
          row.push(
            m.birthDate
              ? `${m.birthDate} (${m.birthCalendar ?? "양력"})`
              : "-"
          );
        }
        if (includeAddress) {
          row.push(m.address || "-");
        }
        lines.push(row.map(esc).join(","));
      }
    }

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}${tx("_목장별연락망_")}${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalCount = groupedDirectory.reduce(
    (s, g) => s + g.members.length,
    0
  );

  const colWidths = useMemo(() => {
    if (!includeBirthday && !includeAddress) {
      return {
        name: "18%",
        role: "18%",
        phone: "30%",
        note: "34%",
      };
    }
    if (includeBirthday && !includeAddress) {
      return {
        name: "17%",
        role: "15%",
        phone: "26%",
        birthday: "16%",
        note: "26%",
      };
    }
    if (!includeBirthday && includeAddress) {
      return {
        name: "15%",
        role: "13%",
        phone: "22%",
        address: "50%",
      };
    }
    return {
      name: "14%",
      role: "12%",
      phone: "20%",
      birthday: "14%",
      address: "40%",
    };
  }, [includeBirthday, includeAddress]);

  const showNoteCol = !includeAddress;
  const totalColCount =
    3 + (includeBirthday ? 1 : 0) + (includeAddress ? 1 : 0) + (showNoteCol ? 1 : 0);

  const isModal = mode === "modal";

  return (
    <div
      className={
        isModal
          ? "w-full max-w-5xl rounded-2xl bg-slate-100 shadow-2xl border border-slate-300 overflow-hidden max-h-[92vh] flex flex-col directory-modal-shell"
          : "space-y-4"
      }
    >
      {/* Header + Filter Bar */}
      <div
        className={
          isModal
            ? "contents"
            : "no-print bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden"
        }
      >
        <div className="no-print bg-white px-5 py-4 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {tx("목장별 연락망 인쇄 · 내보내기")}
              </h2>
              <p className="text-xs text-slate-500">
                총 {groupedDirectory.length}{tx("개 목장 · ")}{totalCount}명 (개인정보
                보호를 위해 필요한 항목만 체크해 출력하세요)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className={`${UI_TOOLBAR_BTN} bg-slate-900 hover:bg-slate-800 text-white`}
            >
              <Printer className={UI_TOOLBAR_ICON} />
              A4 인쇄 / PDF 저장
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white`}
            >
              <Download className={UI_TOOLBAR_ICON} />
              CSV 다운로드
            </button>
            {isModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Options */}
        <div
          className={`no-print bg-white px-5 py-3 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700 shrink-0 ${
            isModal ? "border-b border-slate-300" : ""
          }`}
        >
          <span className="text-slate-500">포함 항목 선택:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeBirthday}
              onChange={(e) => setIncludeBirthday(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            생일 포함
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAddress}
              onChange={(e) => setIncludeAddress(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            집주소 포함
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeNewcomers}
              onChange={(e) => setIncludeNewcomers(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            새가족(진행중) 포함
          </label>
        </div>
      </div>

      {/* Printable Directory Content */}
      <div
        className={
          isModal ? "flex-1 overflow-y-auto p-5 directory-modal-body" : ""
        }
      >
        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 not-print:max-md:p-4 space-y-5 directory-print-sheet print:border-0 print:shadow-none print:p-0">
          <div className="flex items-end justify-between border-b-2 border-slate-900 pb-3 not-print:max-md:flex-col not-print:max-md:items-start not-print:max-md:gap-1">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                {getRegistryName(settings)}
              </p>
              <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
                {tx("목장별 연락망")}
              </h1>
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              기준일: {formatDotDate(getTodayISO())} · 총 {totalCount}명 (대외비)
            </p>
          </div>

          <div className="space-y-4">
            {groupedDirectory.map((grp) => {
              const style = getSafeCellGroupStyle(grp.color);
              return (
                <section
                  key={grp.id}
                  className={`rounded-xl border ${style.border} overflow-hidden break-inside-avoid`}
                >
                  <div
                    className={`px-3.5 py-2 ${style.bg} border-b ${style.border} flex items-center justify-between`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${style.dot}`}
                      />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {grp.name}
                      </h3>
                      <span className="text-xs text-slate-600">
                        {tx("리더 ")}{grp.leaderName || "-"}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-700 tabular-nums">
                      {grp.members.length}명
                    </span>
                  </div>

                  {/* 모바일 화면 전용: 2줄 카드 행 (PC·인쇄는 아래 표 그대로) */}
                  <ul className="md:hidden print:hidden divide-y divide-slate-200">
                    {grp.members.length === 0 ? (
                      <li className="py-3 text-center text-[13px] text-slate-400">
                        {tx("소속 목원이 없습니다.")}
                      </li>
                    ) : (
                      grp.members.map((m) => (
                        <li key={m.id} className="px-3.5 py-2.5 space-y-1">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <span className="shrink-0 text-sm font-bold text-slate-900">
                              {m.name}
                            </span>
                            <span className="shrink-0 text-[13px] text-slate-600">
                              {formatMemberRole(m)}
                            </span>
                            {m.name === grp.leaderName && (
                              <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                <Crown className="w-3 h-3" />
                                {tx("리더")}
                              </span>
                            )}
                            <span className="ml-auto min-w-0 truncate pl-2 text-right text-[13px] text-slate-500">
                              {m.household || "-"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 text-[14px] tabular-nums whitespace-nowrap">
                            {m.phone ? (
                              <a
                                href={`tel:${m.phone.replace(/[^0-9+]/g, "")}`}
                                className="inline-flex items-center gap-1.5 py-0.5 font-semibold text-teal-800"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                {formatPhoneDisplay(m.phone)}
                              </a>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 py-0.5 text-slate-400">
                                <Phone className="w-3.5 h-3.5 shrink-0" />-
                              </span>
                            )}
                            {includeBirthday && m.birthDate && (
                              <span className="text-[13px] text-slate-600">
                                {formatShortDate(m.birthDate)} (
                                {m.birthCalendar === "음력" ? "음" : "양"})
                              </span>
                            )}
                          </div>
                          {includeAddress && m.address && (
                            <p className="text-[13px] leading-snug text-slate-600 break-words">
                              {m.address}
                            </p>
                          )}
                        </li>
                      ))
                    )}
                  </ul>

                  <table className="hidden md:table print:table w-full table-fixed text-left border-collapse text-xs">
                    <colgroup>
                      <col style={{ width: colWidths.name }} />
                      <col style={{ width: colWidths.role }} />
                      <col style={{ width: colWidths.phone }} />
                      {includeBirthday && (
                        <col style={{ width: colWidths.birthday }} />
                      )}
                      {includeAddress && (
                        <col style={{ width: colWidths.address }} />
                      )}
                      {showNoteCol && (
                        <col style={{ width: colWidths.note }} />
                      )}
                    </colgroup>
                    <thead>
                      <tr className="divide-x divide-slate-200">
                        <th className="py-1.5 px-3">이름</th>
                        <th className="py-1.5 px-2.5">직분</th>
                        <th className="py-1.5 px-2.5">연락처</th>
                        {includeBirthday && (
                          <th className="py-1.5 px-2.5">생년월일</th>
                        )}
                        {includeAddress && (
                          <th className="py-1.5 px-3">집주소</th>
                        )}
                        {showNoteCol && (
                          <th className="py-1.5 px-3">세대 / 가족</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {grp.members.length === 0 ? (
                        <tr>
                          <td
                            colSpan={totalColCount}
                            className="py-3 text-center text-slate-400"
                          >
                            {tx("소속 목원이 없습니다.")}
                          </td>
                        </tr>
                      ) : (
                        grp.members.map((m) => {
                          const isLeader = m.name === grp.leaderName;
                          return (
                            <tr
                              key={m.id}
                              className="divide-x divide-slate-200"
                            >
                              <td className="py-1.5 px-3">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="font-bold text-slate-900">
                                    {m.name}
                                  </span>
                                  {isLeader && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                      <Crown className="w-2.5 h-2.5" />
                                      {tx("리더")}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-1.5 px-2.5 text-slate-600 truncate">
                                {formatMemberRole(m)}
                              </td>
                              <td className="py-1.5 px-2.5 tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                                {m.phone || "-"}
                              </td>
                              {includeBirthday && (
                                <td className="py-1.5 px-2.5 tabular-nums text-slate-600 whitespace-nowrap">
                                  {m.birthDate
                                    ? `${formatShortDate(m.birthDate)} (${
                                        m.birthCalendar === "음력"
                                          ? "음"
                                          : "양"
                                      })`
                                    : "-"}
                                </td>
                              )}
                              {includeAddress && (
                                <td className="py-1.5 px-3 text-slate-600 break-words">
                                  {m.address || "-"}
                                </td>
                              )}
                              {showNoteCol && (
                                <td className="py-1.5 px-3 text-slate-600 truncate">
                                  {m.household || "-"}
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </section>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmergencyDirectoryModal({
  isOpen,
  onClose,
}: EmergencyDirectoryModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs directory-modal-backdrop">
      <EmergencyDirectoryPanel mode="modal" onClose={onClose} />
    </div>
  );
}
