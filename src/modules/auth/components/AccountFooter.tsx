"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  KeyRound,
  Loader2,
  LogOut,
  RotateCcw,
  TriangleAlert,
  UserCog,
  Check,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { isNewcomerTeamGroup } from "@/modules/groups";
import { useAuth } from "../AuthProvider";
import {
  ROLE_BADGE_STYLES,
  ROLE_LABELS,
  USER_ROLES,
  formatRoleCombo,
  type UserRole,
} from "../types";
import { canOpenSettings, getHomePath } from "../permissions";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { useLabelText } from "@/modules/settings/use-church-labels";

function formatClock(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

export function SyncStatusLine() {
  const { dataMode, cloud } = useChurchStore();
  if (dataMode === "local") {
    return (
      <span className="inline-flex items-center gap-1 truncate">
        <CloudOff className="w-3 h-3 shrink-0" />
        로컬 자동 저장 중
      </span>
    );
  }
  if (cloud.status === "error") {
    return (
      <button
        type="button"
        onClick={cloud.retry}
        title={cloud.error ?? "동기화 오류"}
        className="inline-flex items-center gap-1 truncate text-rose-600 font-semibold"
      >
        <TriangleAlert className="w-3 h-3 shrink-0" />
        동기화 오류 · 다시 시도
      </button>
    );
  }
  if (cloud.backgroundSync) {
    // 캐시 화면을 먼저 띄운 뒤 서버 최신 데이터를 받는 중 — 은은하게만 표시
    return (
      <span className="inline-flex items-center gap-1 truncate text-emerald-700">
        <Cloud className="w-3 h-3 shrink-0" />
        클라우드
        <span className="text-[11px] font-medium text-slate-400 animate-pulse">동기화 중...</span>
      </span>
    );
  }
  if (cloud.status === "syncing" || cloud.status === "connecting") {
    return (
      <span className="inline-flex items-center gap-1 truncate text-teal-700">
        <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
        클라우드 동기화 중…
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 truncate text-emerald-700">
      <Cloud className="w-3 h-3 shrink-0" />
      클라우드 연동됨 {formatClock(cloud.lastSyncedAt)}
    </span>
  );
}

/** 사이드바·모바일 메뉴 하단: 현재 계정 · 권한 미리보기 전환 · 로그아웃 · (로컬) 샘플 초기화 */
export function AccountFooter({
  onNavigate,
  onReset,
}: {
  onNavigate?: () => void;
  onReset?: () => void;
}) {
  const tx = useLabelText();
  const router = useRouter();
  const auth = useAuth();
  const { cellGroups, access, dataMode } = useChurchStore();
  const [open, setOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const passwordHere =
    dataMode === "cloud" && !auth.isPreviewing && !canOpenSettings(auth.actualRoles);
  const leaderGroups = cellGroups.filter((g) => !isNewcomerTeamGroup(g));
  // 목장 리더를 누르면 바로 아래에 목장 칩 목록이 펼쳐짐 (한 번 터치로 해당 목장 리더 화면)
  const [leaderOpen, setLeaderOpen] = useState(false);
  const leaderChipsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (leaderOpen) leaderChipsRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [leaderOpen]);
  const currentLeaderGroupId =
    auth.isPreviewing && auth.effectiveRole === "leader"
      ? auth.effectiveLeaderGroupId ?? null
      : null;

  const displayName =
    auth.isPreviewing || dataMode === "local"
      ? auth.isPreviewing
        ? `${tx(ROLE_LABELS[auth.effectiveRole])} 미리보기`
        : auth.user?.name ?? "담임목사"
      : auth.user?.name ?? "사용자";

  const pick = (role: UserRole, leaderGroupId?: string) => {
    auth.setPreview(
      role === "pastor" ? null : role,
      role === "leader" ? leaderGroupId ?? null : undefined
    );
    setOpen(false);
    setLeaderOpen(false);
    onNavigate?.();
    router.push(getHomePath(role));
  };

  return (
    <div className="rounded-xl bg-slate-50 border border-slate-300 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-[11px] font-bold shrink-0 ${
              ROLE_BADGE_STYLES[auth.effectiveRole]
            }`}
          >
            {tx(ROLE_LABELS[auth.effectiveRole]).slice(0, 2)}
          </div>
          <div className="min-w-0">
            <p
              className="text-xs font-semibold text-slate-800 truncate"
              title={
                dataMode === "cloud" && !auth.isPreviewing
                  ? tx(formatRoleCombo(auth.actualRoles))
                  : undefined
              }
            >
              {displayName}
              {dataMode === "cloud" && !auth.isPreviewing && auth.actualRoles.length > 1 && (
                <span className="ml-1 font-medium text-slate-500">
                  · {tx(formatRoleCombo(auth.actualRoles))}
                </span>
              )}
            </p>
            <p className="text-[12px] text-slate-500 truncate">
              <SyncStatusLine />
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {auth.canPreview && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              title="권한 미리보기 전환"
              className={`p-1.5 rounded-lg transition-colors ${
                open || auth.isPreviewing
                  ? "bg-teal-100 text-teal-800"
                  : "text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
              }`}
            >
              {open ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <UserCog className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          {dataMode === "local" && access.isAdmin && onReset && (
            <button
              type="button"
              onClick={onReset}
              title="샘플 데이터 초기화"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {dataMode === "cloud" && (
            <button
              type="button"
              onClick={() => void auth.signOut()}
              title="로그아웃"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 비밀번호 변경은 교회 설정 > 사용자 · 권한(MyPasswordCard)에 있음. 설정 화면이 없는 계정만 여기서 변경 */}
      {passwordHere && (
        <button
          type="button"
          onClick={() => setPasswordOpen(true)}
          className="w-full flex items-center gap-1.5 px-3 py-1.5 border-t border-slate-200 text-[12px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 text-left transition-colors"
        >
          <KeyRound className="w-3.5 h-3.5 text-slate-400" />
          비밀번호 변경
        </button>
      )}

      {auth.isPreviewing && !open && (
        <button
          type="button"
          onClick={() => {
            auth.setPreview(null);
            onNavigate?.();
            router.push("/");
          }}
          className="w-full px-3 py-1.5 bg-amber-50 border-t border-amber-200 text-[12px] font-bold text-amber-800 hover:bg-amber-100 text-left"
        >
          미리보기 중 · 담임목사 화면으로 돌아가기
        </button>
      )}

      {open && auth.canPreview && (
        <div className="border-t border-slate-300 bg-white p-2 space-y-1">
          <p className="px-2 pt-1 pb-0.5 text-[11.5px] font-bold text-slate-400">
            권한별 화면 미리보기
          </p>
          {USER_ROLES.map((role) => {
            const current =
              role === "pastor"
                ? !auth.isPreviewing
                : auth.isPreviewing && auth.effectiveRole === role;
            if (role === "leader") {
              return (
                <div key={role}>
                  <button
                    type="button"
                    onClick={() => setLeaderOpen((v) => !v)}
                    aria-expanded={leaderOpen}
                    disabled={leaderGroups.length === 0}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors disabled:opacity-40 ${
                      current
                        ? "bg-teal-50 text-teal-800"
                        : leaderOpen
                        ? "bg-slate-100 text-slate-800"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span>{tx(ROLE_LABELS[role])}</span>
                    <span className="inline-flex items-center gap-1">
                      {current && <Check className="w-3.5 h-3.5" />}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                          leaderOpen ? "rotate-180" : ""
                        }`}
                      />
                    </span>
                  </button>
                  {leaderOpen && (
                    <div ref={leaderChipsRef} className="flex flex-wrap gap-1.5 px-2 pt-1.5 pb-2">
                      {leaderGroups.map((g) => {
                        const on = currentLeaderGroupId === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => pick("leader", g.id)}
                            className={`px-2.5 py-1.5 rounded-full border text-[12px] font-bold whitespace-nowrap transition-colors ${
                              on
                                ? "bg-teal-700 border-teal-700 text-white"
                                : "bg-white border-slate-300 text-slate-700 hover:border-teal-400 hover:bg-teal-50"
                            }`}
                          >
                            {g.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }
            return (
              <button
                key={role}
                type="button"
                onClick={() => pick(role)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                  current
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>{tx(ROLE_LABELS[role])}</span>
                {current && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
          {dataMode === "local" && (
            <Link
              href="/login"
              prefetch={false}
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="block px-2.5 py-1.5 text-[12px] font-semibold text-slate-500 hover:text-teal-700"
            >
              로그인 화면 열기 →
            </Link>
          )}
        </div>
      )}

      {passwordHere && (
        <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      )}
    </div>
  );
}
