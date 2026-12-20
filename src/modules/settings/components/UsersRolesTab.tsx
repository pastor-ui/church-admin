"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BellRing,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCog,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isMissingExtraRolesError, useAuth } from "@/modules/auth/AuthProvider";
import {
  EXTRA_ROLES,
  ROLE_BADGE_STYLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  USER_ROLES,
  combineRoles,
  formatRoleCombo,
  normalizeExtraRoles,
  type ExtraRole,
  type ProfileRole,
} from "@/modules/auth/types";
import { isNewcomerTeamGroup } from "@/modules/groups";
import { useLabelText } from "@/modules/settings/use-church-labels";

interface ProfileRow {
  id: string;
  email: string | null;
  display_name: string | null;
  role: ProfileRole;
  extra_roles: ExtraRole[];
  leader_group_id: string | null;
  created_at: string | null;
}

type ProfilePatch = Partial<Pick<ProfileRow, "role" | "extra_roles" | "leader_group_id">>;

const ROLE_OPTIONS: ProfileRole[] = ["pending", ...USER_ROLES];

/** 사용자 이름 최대 길이 (가입 트리거 handle_new_user 의 left(…, 60) 과 같음) */
const NAME_MAX_LENGTH = 60;

function normalizeDisplayName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** 겸직 체크박스 라벨 */
const EXTRA_ROLE_LABELS: Record<ExtraRole, string> = {
  viewer: "열람 전용",
  finance: "재정 담당자",
  leader: "목장 리더",
};

function hasLeaderRole(row: Pick<ProfileRow, "role" | "extra_roles">): boolean {
  return row.role === "leader" || row.extra_roles.includes("leader");
}

function formatCreatedAt(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
    d.getDate()
  ).padStart(2, "0")} 신청`;
}

/** 현재 권한 조합 배지 (예: `열람 전용 + 재정`) */
function ComboBadge({ row }: { row: ProfileRow }) {
  const tx = useLabelText();
  if (row.role === "pending") {
    return (
      <span className={`inline-flex px-2 py-0.5 rounded-md border text-[11.5px] font-bold ${ROLE_BADGE_STYLES.pending}`}>
        승인 대기
      </span>
    );
  }
  const roles = combineRoles(row.role, row.extra_roles);
  return (
    <span
      className={`inline-flex px-2 py-0.5 rounded-md border text-[11.5px] font-bold whitespace-nowrap ${
        roles.length > 1
          ? "bg-indigo-50 text-indigo-800 border-indigo-200"
          : ROLE_BADGE_STYLES[row.role]
      }`}
    >
      {tx(formatRoleCombo(roles))}
    </span>
  );
}

/**
 * 교회 설정 > 사용자 · 권한
 *  - 로컬 모드: 4종 권한 설명 + 권한 미리보기(테스트용 로그인 화면) 안내
 *  - 클라우드 모드(담임목사): 사용 신청 계정 목록(승인 대기 맨 위) · 기본 역할 · 추가 권한(겸직) ·
 *    목장 리더 담당 목장 지정 (profiles 테이블 · 최종 차단은 supabase RLS · 가드 트리거)
 */
export function UsersRolesTab() {
  const tx = useLabelText();
  const { dataMode, access, cellGroups } = useChurchStore();
  const auth = useAuth();
  const leaderGroups = cellGroups.filter((g) => !isNewcomerTeamGroup(g));

  const [rows, setRows] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [multiRoleReady, setMultiRoleReady] = useState(true);
  /** 이름 인라인 수정 중인 계정 (한 번에 하나) */
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [nameSavingId, setNameSavingId] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const canManage = dataMode === "cloud" && access.isAdmin && !access.isPreviewing;
  const { refreshPendingCount, pendingCount } = auth;

  const load = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client || !canManage) return;
    setLoading(true);
    setError(null);
    const first = await client
      .from("profiles")
      .select("id,email,display_name,role,extra_roles,leader_group_id,created_at")
      .order("created_at", { ascending: true });
    let data: unknown[] | null = first.data;
    let err = first.error;
    let ready = true;
    if (err && isMissingExtraRolesError(err)) {
      // 서버 SQL(install.sql) 실행 전: 겸직 없이 기존 방식으로 표시
      ready = false;
      const legacy = await client
        .from("profiles")
        .select("id,email,display_name,role,leader_group_id,created_at")
        .order("created_at", { ascending: true });
      data = legacy.data;
      err = legacy.error;
    }
    setMultiRoleReady(ready);
    if (err) {
      setError(`계정 목록을 불러오지 못했습니다: ${err.message}`);
    } else {
      const raw = (data ?? []) as (Omit<ProfileRow, "extra_roles"> & { extra_roles?: unknown })[];
      setRows(
        raw.map((r) => ({
          ...r,
          extra_roles: normalizeExtraRoles(r.extra_roles, r.role),
        }))
      );
    }
    setLoading(false);
  }, [canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  // 새 사용 신청(실시간 알림으로 승인 대기 수가 바뀜) → 목록도 다시 불러오기
  //  (목록 기준 숫자와 다를 때만 재조회 — 최신 목록·로딩 상태는 ref 로 읽음)
  const syncRef = useRef({ loadedPending: 0, loading: false, load });
  syncRef.current = {
    loadedPending: rows.filter((r) => r.role === "pending").length,
    loading,
    load,
  };
  useEffect(() => {
    if (!canManage) return;
    const s = syncRef.current;
    if (!s.loading && pendingCount !== s.loadedPending) void s.load();
  }, [pendingCount, canManage]);

  /** 승인 대기 신청자 먼저 → 나머지는 신청 순 */
  const sortedRows = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const ap = a.role === "pending" ? 0 : 1;
        const bp = b.role === "pending" ? 0 : 1;
        if (ap !== bp) return ap - bp;
        return (a.created_at ?? "").localeCompare(b.created_at ?? "");
      }),
    [rows]
  );

  const pastorCount = rows.filter((r) => r.role === "pastor").length;
  const pendingRows = rows.filter((r) => r.role === "pending").length;

  /**
   * 담임목사(최고 관리자) 보호: 본인 계정이거나 마지막 남은 담임목사면 강등·삭제 차단
   * (서버에서도 supabase 가드 트리거가 한 번 더 거부)
   */
  const protectionReason = (row: ProfileRow): string | null => {
    if (row.id === auth.user?.id) {
      return "본인 계정은 권한 강등·삭제를 할 수 없습니다. (다른 담임목사 계정에서 변경)";
    }
    if (row.role === "pastor" && pastorCount <= 1) {
      return "마지막 남은 담임목사 계정은 권한 강등·삭제를 할 수 없습니다.";
    }
    return null;
  };

  const updateRow = async (row: ProfileRow, patch: ProfilePatch) => {
    const client = getSupabaseClient();
    if (!client) return;
    const nextRole = patch.role ?? row.role;
    if (row.role === "pastor" && nextRole !== "pastor") {
      const reason = protectionReason(row);
      if (reason) {
        setError(reason);
        return;
      }
      if (
        !window.confirm(
          `${row.display_name || row.email}님의 담임목사(최고 관리자) 권한을 해제합니다. 계속할까요?`
        )
      ) {
        return;
      }
    }
    if (nextRole === "pastor" && row.role !== "pastor") {
      if (
        !window.confirm(
          `${row.display_name || row.email}님에게 담임목사(최고 관리자) 권한을 부여합니다.\n모든 교적·재정 데이터와 사용자 권한을 관리할 수 있게 됩니다. 계속할까요?`
        )
      ) {
        return;
      }
    }
    // 겸직 정리: 승인 대기·담임목사는 겸직 없음, 기본 역할과 같은 값 제거 (서버 트리거도 같은 규칙)
    const baseExtras = patch.extra_roles ?? row.extra_roles;
    const nextExtras: ExtraRole[] =
      nextRole === "pending" || nextRole === "pastor"
        ? []
        : EXTRA_ROLES.filter((r) => r !== nextRole && baseExtras.includes(r));
    const leaderNext = nextRole === "leader" || nextExtras.includes("leader");
    const fullPatch: ProfilePatch = {
      ...patch,
      ...(multiRoleReady ? { extra_roles: nextExtras } : {}),
      leader_group_id: leaderNext
        ? patch.leader_group_id ?? row.leader_group_id ?? leaderGroups[0]?.id ?? null
        : null,
    };
    setSavingId(row.id);
    setError(null);
    const { error: err } = await client
      .from("profiles")
      .update(fullPatch)
      .eq("id", row.id);
    setSavingId(null);
    if (err) {
      setError(
        isMissingExtraRolesError(err)
          ? "추가 권한(겸직)을 저장하려면 Supabase 에 supabase/install.sql 을 먼저 실행해 주세요."
          : `권한 변경 실패: ${err.message}`
      );
      return;
    }
    setRows((prev) =>
      prev.map((r) =>
        r.id === row.id
          ? {
              ...r,
              ...fullPatch,
              extra_roles: multiRoleReady ? nextExtras : r.extra_roles,
            }
          : r
      )
    );
    // 홈 배너·사이드바·모바일 메뉴·설정 탭 배지 즉시 갱신
    void refreshPendingCount();
    if (row.id === auth.user?.id) void auth.refreshProfile();
  };

  const toggleExtra = (row: ProfileRow, extra: ExtraRole, checked: boolean) => {
    const next = checked
      ? [...row.extra_roles, extra]
      : row.extra_roles.filter((r) => r !== extra);
    void updateRow(row, { extra_roles: EXTRA_ROLES.filter((r) => next.includes(r)) });
  };

  const deleteRow = async (row: ProfileRow) => {
    const client = getSupabaseClient();
    if (!client) return;
    const reason = protectionReason(row);
    if (reason) {
      setError(reason);
      return;
    }
    if (
      !window.confirm(
        `${row.display_name || row.email} 계정의 앱 접근 권한(프로필)을 삭제합니다.\n삭제 후에는 로그인해도 데이터에 접근할 수 없습니다. 계속할까요?`
      )
    ) {
      return;
    }
    setSavingId(row.id);
    setError(null);
    const { error: err } = await client.from("profiles").delete().eq("id", row.id);
    setSavingId(null);
    if (err) {
      setError(`계정 삭제 실패: ${err.message}`);
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    void refreshPendingCount();
  };

  /** 이름 ✏ 인라인 수정 — 본인(담임목사) 행도 허용 (역할·삭제 잠금과 무관) */
  const startEditName = (row: ProfileRow) => {
    setEditingNameId(row.id);
    setNameDraft(row.display_name ?? "");
    setNameError(null);
  };

  const cancelEditName = () => {
    setEditingNameId(null);
    setNameDraft("");
    setNameError(null);
  };

  const saveName = async (row: ProfileRow) => {
    const client = getSupabaseClient();
    if (!client || nameSavingId) return;
    const name = normalizeDisplayName(nameDraft);
    if (!name) {
      setNameError("이름을 입력해 주세요.");
      return;
    }
    if (name.length > NAME_MAX_LENGTH) {
      setNameError(`이름은 ${NAME_MAX_LENGTH}자 이내로 입력해 주세요.`);
      return;
    }
    if (name === (row.display_name ?? "").trim()) {
      cancelEditName();
      return;
    }
    setNameSavingId(row.id);
    setNameError(null);
    // 이름(display_name)만 바꿈 — 역할·겸직·담당 목장은 건드리지 않음
    //  (서버: 담임목사만 profiles 수정 가능한 RLS + 권한 변경 차단 트리거 그대로)
    const { data, error: err } = await client
      .from("profiles")
      .update({ display_name: name })
      .eq("id", row.id)
      .select("id,display_name");
    setNameSavingId(null);
    if (err) {
      setNameError(`이름 저장 실패: ${err.message}`);
      return;
    }
    if (!data || data.length === 0) {
      // RLS 로 막혀 바뀐 행이 없을 때 (권한 없음·이미 삭제된 계정)
      setNameError("이름을 저장하지 못했습니다. 담임목사 계정으로 다시 로그인한 뒤 시도해 주세요.");
      return;
    }
    const saved = (data[0] as { display_name: string | null }).display_name ?? name;
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, display_name: saved } : r)));
    cancelEditName();
    // 본인 이름이면 좌측 하단 계정 영역(모바일 전체 메뉴 포함)도 바로 갱신
    if (row.id === auth.user?.id) void auth.refreshProfile();
  };

  const renderRoleSelect = (row: ProfileRow, locked: string | null) => (
    <select
      value={row.role}
      disabled={savingId === row.id || Boolean(locked)}
      title={locked ?? "기본 역할"}
      aria-label="기본 역할"
      onChange={(e) =>
        void updateRow(row, {
          role: e.target.value as ProfileRole,
        })
      }
      className={`rounded-lg border px-2 py-1.5 text-xs font-bold disabled:opacity-70 disabled:cursor-not-allowed ${ROLE_BADGE_STYLES[row.role]}`}
    >
      {ROLE_OPTIONS.map((r) => (
        <option key={r} value={r}>
          {tx(ROLE_LABELS[r])}
        </option>
      ))}
    </select>
  );

  /** 추가 권한(겸직) 체크박스 — 기본 역할이 승인 대기·담임목사가 아닐 때만 */
  const renderExtras = (row: ProfileRow, locked: string | null) => {
    if (row.role === "pending" || row.role === "pastor") {
      return (
        <span className="text-[11.5px] text-slate-400">
          {row.role === "pending" ? "기본 역할을 먼저 지정" : "전체 권한 (겸직 불필요)"}
        </span>
      );
    }
    if (!multiRoleReady) {
      return (
        <span className="text-[11.5px] text-amber-700 font-semibold">
          SQL 패치 실행 후 사용
        </span>
      );
    }
    return (
      <div className="flex flex-wrap gap-1.5">
        {EXTRA_ROLES.filter((r) => r !== row.role).map((extra) => {
          const checked = row.extra_roles.includes(extra);
          return (
            <label
              key={extra}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11.5px] font-bold cursor-pointer select-none whitespace-nowrap transition-colors ${
                checked
                  ? ROLE_BADGE_STYLES[extra]
                  : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"
              } ${savingId === row.id || locked ? "opacity-60 cursor-not-allowed" : ""}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={savingId === row.id || Boolean(locked)}
                onChange={(e) => toggleExtra(row, extra, e.target.checked)}
                className="w-3.5 h-3.5 accent-teal-700"
              />
              {tx(EXTRA_ROLE_LABELS[extra])}
            </label>
          );
        })}
      </div>
    );
  };

  const renderGroupSelect = (row: ProfileRow) => (
    <select
      value={row.leader_group_id ?? ""}
      disabled={savingId === row.id}
      aria-label={tx("담당 목장")}
      onChange={(e) =>
        void updateRow(row, {
          leader_group_id: e.target.value || null,
        })
      }
      className={`max-w-full rounded-lg border bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 ${
        row.leader_group_id ? "border-slate-300" : "border-amber-400 ring-2 ring-amber-100"
      }`}
    >
      <option value="">{tx("목장 선택")}</option>
      {leaderGroups.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
    </select>
  );

  const renderDeleteButton = (row: ProfileRow, locked: string | null) => (
    <button
      type="button"
      onClick={() => void deleteRow(row)}
      disabled={savingId === row.id || Boolean(locked)}
      title={locked ?? "앱 접근 권한(프로필) 삭제"}
      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-bold whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
    >
      <Trash2 className="w-3 h-3" />
      계정 삭제
    </button>
  );

  const renderNameEditor = (row: ProfileRow) => {
    const saving = nameSavingId === row.id;
    return (
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={nameDraft}
            autoFocus
            maxLength={NAME_MAX_LENGTH}
            disabled={saving}
            aria-label="사용자 이름"
            placeholder="실명 입력"
            onChange={(e) => {
              setNameDraft(e.target.value);
              if (nameError) setNameError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void saveName(row);
              } else if (e.key === "Escape") {
                e.preventDefault();
                cancelEditName();
              }
            }}
            className="w-40 min-w-0 rounded-lg border border-teal-400 bg-white px-2 py-1 text-sm font-semibold text-slate-900 outline-none ring-2 ring-teal-100 focus:border-teal-500 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => void saveName(row)}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {saving && <Loader2 className="w-3 h-3 animate-spin" />}
            저장
          </button>
          <button
            type="button"
            onClick={cancelEditName}
            disabled={saving}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11.5px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
          >
            취소
          </button>
        </div>
        {nameError && (
          <p className="text-[11px] font-semibold text-rose-700">{nameError}</p>
        )}
      </div>
    );
  };

  const renderIdentity = (row: ProfileRow) => (
    <div className="min-w-0">
      {editingNameId === row.id && renderNameEditor(row)}
      <p className="font-semibold text-slate-900 break-keep flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {editingNameId !== row.id && (
          <>
            <span>{row.display_name?.trim() || "(이름 없음)"}</span>
            <button
              type="button"
              onClick={() => startEditName(row)}
              disabled={Boolean(nameSavingId)}
              title="이름 수정"
              aria-label={`${row.display_name?.trim() || "이름 없음"} 이름 수정`}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-teal-700 disabled:opacity-40"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        {row.id === auth.user?.id && (
          <span className="text-[11px] text-teal-700">(나)</span>
        )}
        <ComboBadge row={row} />
      </p>
      <p className="text-xs text-slate-500 break-all">{row.email}</p>
      {row.role === "pending" && row.created_at && (
        <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
          {formatCreatedAt(row.created_at)} · 기본 역할을 지정하면 바로 이용할 수 있습니다
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">4종 사용자 권한</h2>
            <p className="text-xs text-slate-500">
              화면 메뉴·버튼은 권한에 맞게 자동으로 숨겨지며, 클라우드 모드에서는
              서버 보안 정책(RLS)이 데이터 접근을 최종 차단합니다.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {USER_ROLES.map((role) => (
            <div key={role} className="rounded-xl border border-slate-200 p-3.5">
              <span
                className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-bold ${ROLE_BADGE_STYLES[role]}`}
              >
                {tx(ROLE_LABELS[role])}
              </span>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                {tx(ROLE_DESCRIPTIONS[role])}
              </p>
            </div>
          ))}
        </div>
        <p className="rounded-xl bg-indigo-50/60 border border-indigo-200 px-4 py-3 text-xs text-indigo-900 leading-relaxed break-keep">
          <strong>추가 권한(겸직)</strong>{tx(" — 한 계정에 열람 전용·재정 담당자·목장 리더를 함께 줄 수 있습니다. 예) ")}<strong>열람 전용 + 재정</strong>{tx(": 전체 메뉴를 열람하되 교적·출석은 읽기 전용, 재정 3개 메뉴에서만 입력·수정·출력. 목장 리더를 겸하면")}
          <strong>{tx(" 내 목장")}</strong>{tx(" 메뉴에서 담당 목장 출석을 체크합니다. 교회 설정과 월별 확인 잠금 해제는 계속 담임목사 전용입니다.")}
        </p>
        {dataMode === "local" && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-xs text-amber-900 leading-relaxed flex flex-wrap items-center gap-2">
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>
              로컬 모드에서는 계정 없이 <strong>권한 미리보기</strong>로 각 화면을
              테스트할 수 있습니다.
            </span>
            <Link
              href="/login"
              prefetch={false}
              className="ml-auto font-bold text-teal-800 underline underline-offset-2"
            >
              권한 전환(로그인) 화면 열기 →
            </Link>
          </div>
        )}
      </section>

      {dataMode === "cloud" && (
        <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                <UserCog className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  계정별 권한 지정
                  {pendingRows > 0 && (
                    <span className="inline-flex items-center rounded-full bg-rose-500 px-2 py-0.5 text-[11.5px] font-bold text-white">
                      승인 대기 {pendingRows}명
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  새로 신청한 계정은 <strong>승인 대기</strong> 상태로 맨 위에 표시됩니다.
                  기본 역할을 지정하면 바로 사용할 수 있습니다. 이름 옆 ✏ 버튼으로
                  이름을 고칠 수 있습니다.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void load();
                void refreshPendingCount();
              }}
              disabled={!canManage || loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              새로고침
            </button>
          </div>

          {!canManage ? (
            <p className="text-xs text-amber-700 font-semibold">
              담임목사 계정(권한 미리보기 해제 상태)에서만 권한을 관리할 수 있습니다.
            </p>
          ) : (
            <>
              {!multiRoleReady && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 flex items-start gap-2 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    추가 권한(겸직)을 쓰려면 Supabase SQL Editor 에서{" "}
                    <code className="font-mono">supabase/install.sql</code> 을 한 번
                    실행해 주세요. 실행 전에도 기본 역할 지정은 그대로 됩니다.
                  </span>
                </div>
              )}
              {pendingRows > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 flex items-center gap-2">
                  <BellRing className="w-4 h-4 shrink-0" />
                  새 계정 사용 신청(승인 대기) {pendingRows}명 — 신청자 이름을 확인하고 기본 역할을
                  지정해 주세요.
                </div>
              )}
              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}
              {/* 모바일(<768px): 계정별 카드 */}
              <div className="md:hidden space-y-3">
                {sortedRows.map((row) => {
                  const locked = protectionReason(row);
                  const pending = row.role === "pending";
                  return (
                    <div
                      key={row.id}
                      className={`rounded-xl border p-3.5 space-y-3 ${
                        pending ? "border-amber-300 bg-amber-50/50" : "border-slate-200"
                      }`}
                    >
                      {renderIdentity(row)}
                      {locked && (
                        <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-2 text-[11px] font-semibold text-amber-800 leading-relaxed break-keep">
                          <Lock className="w-3 h-3 mt-0.5 shrink-0" />
                          <span>{locked}</span>
                        </p>
                      )}
                      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5">
                        <span className="text-xs font-semibold text-slate-500">기본 역할</span>
                        <div>{renderRoleSelect(row, locked)}</div>
                        <span className="text-xs font-semibold text-slate-500 self-start pt-1">
                          추가 권한
                        </span>
                        <div>{renderExtras(row, locked)}</div>
                        {hasLeaderRole(row) && (
                          <>
                            <span className="text-xs font-semibold text-slate-500">{tx("담당 목장")}</span>
                            <div>{renderGroupSelect(row)}</div>
                          </>
                        )}
                      </div>
                      <div className="flex justify-end pt-1 border-t border-slate-100">
                        {renderDeleteButton(row, locked)}
                      </div>
                    </div>
                  );
                })}
                {rows.length === 0 && !loading && (
                  <p className="py-4 text-center text-xs text-slate-400">
                    가입한 계정이 없습니다.
                  </p>
                )}
              </div>

              {/* PC(768px 이상): 표 */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-3 font-semibold whitespace-nowrap">이름 · 이메일 · 현재 권한</th>
                      <th className="py-2 pr-3 font-semibold whitespace-nowrap">기본 역할</th>
                      <th className="py-2 pr-3 font-semibold whitespace-nowrap">추가 권한 (겸직)</th>
                      <th className="py-2 pr-3 font-semibold whitespace-nowrap">{tx("담당 목장")}</th>
                      <th className="py-2 font-semibold text-right whitespace-nowrap">계정</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedRows.map((row) => {
                      const locked = protectionReason(row);
                      const pending = row.role === "pending";
                      return (
                        <tr key={row.id} className={pending ? "bg-amber-50/60" : undefined}>
                          <td className="py-2.5 pr-3 align-top">
                            {renderIdentity(row)}
                            {locked && (
                              <p className="mt-1 inline-flex items-start gap-1 text-[11px] font-semibold text-amber-700">
                                <Lock className="w-3 h-3 mt-0.5 shrink-0" />
                                {locked}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 align-top">{renderRoleSelect(row, locked)}</td>
                          <td className="py-2.5 pr-3 align-top">{renderExtras(row, locked)}</td>
                          <td className="py-2.5 pr-3 align-top">
                            {hasLeaderRole(row) ? (
                              renderGroupSelect(row)
                            ) : (
                              <span className="text-xs text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 text-right align-top">
                            {renderDeleteButton(row, locked)}
                          </td>
                        </tr>
                      );
                    })}
                    {rows.length === 0 && !loading && (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-xs text-slate-400">
                          가입한 계정이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
