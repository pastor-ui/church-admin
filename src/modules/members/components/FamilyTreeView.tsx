"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { GitBranch, HandCoins, UserPlus } from "lucide-react";
import type { ExternalDonor } from "@/modules/offerings/types";
import { relationToFamilyTree } from "@/modules/offerings/external-donor";
import {
  TREE_QUICK_FAITH_STATUSES,
  getMemberTreeFaith,
  getMemberStatusLabel,
  type ExternalFaithStatus,
  type ExternalFamilyMember,
  type Member,
} from "../types";
import { ageFromBirthYear, getMemberAgeLabel } from "../age";
import { MemberAvatar } from "./MemberAvatar";
import {
  ExternalFamilyDialog,
  FAITH_BADGE_STYLES,
  type ParentOption,
} from "./ExternalFamilyEditor";
import { formatMemberRole } from "../roles";

type TreeNode =
  | {
      kind: "member";
      key: string;
      member: Member;
      relationLabel: string;
      tone: "self" | "spouse" | "normal";
    }
  | {
      kind: "external";
      key: string;
      ext: ExternalFamilyMember;
      ownerId: string;
      relationLabel: string;
      tone: "spouse" | "normal";
    };

interface FamilyUnit {
  key: string;
  label?: string;
  nodes: TreeNode[];
}

interface FamilyTreeViewProps {
  member: Member;
  members: Member[];
  onSelectMember: (memberId: string) => void;
  onUpsertExternal: (ownerId: string, entry: ExternalFamilyMember) => void;
  onDeleteExternal: (ownerId: string, entryId: string) => void;
  /** 이명/휴적·미정착 성도의 가계도 배지 변경 (교적 상태는 그대로) */
  onChangeMemberTreeStatus: (memberId: string, faith: ExternalFaithStatus) => void;
  /**
   * 외부 헌금자 주소록 — 이 성도와 '연결된 성도 가족'으로 등록된 외부 헌금자를
   * 안 다니는 가족 카드(직접 연결 또는 이름 일치)에 참고 배지로 표시. 헌금·영수증은 합치지 않음
   */
  externalDonors?: ExternalDonor[];
  /** 연결 가족을 가계도 카드로 추가했을 때 외부 헌금자 ↔ 카드 직접 연결 저장 */
  onLinkDonorFamily?: (donorId: string, externalFamilyId: string) => void;
}

const GRANDCHILD_RELATIONS = new Set(["손자", "손녀", "외손자", "외손녀"]);
const CHILD_RELATIONS = new Set(["아들", "딸"]);
const CHILD_SPOUSE_RELATIONS = new Set(["사위", "며느리"]);

/**
 * 신앙 가계도 — 본인 중심 위아래 최대 5대 (조부모 → 부모 → 본인·배우자 → 자녀 → 손주)
 *  - 등록 성도: 실선 카드(사진·이름·나이·직분, 클릭 시 그 성도 목회노트로 이동)
 *  - 소천: 회색 실선 카드(故)
 *  - 이명/휴적(기본 타교회)·미정착(기본 미출석) 성도: 점선 카드, 클릭 시 목회노트 이동
 *  - 안 다니는 가족(타교회·미출석·비신자·미등록): 점선 + 웜그레이 배경, 클릭 시 수정
 *  - 점선 카드의 배지를 누르면 타교회·미출석·비신자 원클릭 변경
 */
export function FamilyTreeView({
  member,
  members,
  onSelectMember,
  onUpsertExternal,
  onDeleteExternal,
  onChangeMemberTreeStatus,
  externalDonors = [],
  onLinkDonorFamily,
}: FamilyTreeViewProps) {
  // 배지 원클릭 변경 메뉴 (열린 카드 key)
  const [badgeMenu, setBadgeMenu] = useState<string | null>(null);
  const badgeMenuRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!badgeMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!badgeMenuRef.current?.contains(e.target as Node)) setBadgeMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBadgeMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [badgeMenu]);
  const [dialog, setDialog] = useState<{
    ownerId: string;
    entry: ExternalFamilyMember | null;
    preset?: Partial<ExternalFamilyMember>;
    linkDonorId?: string;
  } | null>(null);

  const tree = useMemo(() => {
    const byId = new Map(members.map((m) => [m.id, m]));
    const used = new Set<string>([`m:${member.id}`]);
    const linked = (m: Member, rel: string) =>
      m.familyLinks
        .filter((fl) => fl.relation === rel)
        .map((fl) => byId.get(fl.memberId))
        .filter((x): x is Member => Boolean(x));
    const mNode = (
      m: Member,
      relationLabel: string,
      tone: "self" | "spouse" | "normal" = "normal"
    ): TreeNode | null => {
      const key = `m:${m.id}`;
      if (used.has(key) && tone !== "self") return null;
      used.add(key);
      return { kind: "member", key, member: m, relationLabel, tone };
    };
    const xNode = (
      ownerId: string,
      ext: ExternalFamilyMember,
      relationLabel?: string,
      tone: "spouse" | "normal" = "normal"
    ): TreeNode | null => {
      const key = `x:${ext.id}`;
      if (used.has(key)) return null;
      used.add(key);
      return {
        kind: "external",
        key,
        ext,
        ownerId,
        relationLabel: relationLabel ?? ext.relation,
        tone,
      };
    };
    const push = (arr: TreeNode[], n: TreeNode | null) => {
      if (n) arr.push(n);
    };
    const exts = (m: Member | undefined) => (m ? m.externalFamily ?? [] : []);

    const selfNode: TreeNode = {
      kind: "member",
      key: `m:${member.id}`,
      member,
      relationLabel: "본인",
      tone: "self",
    };

    // 0세대: 배우자 · 형제자매
    const spouses = linked(member, "배우자");
    const spouse = spouses[0];
    const g0: TreeNode[] = [selfNode];
    for (const sp of spouses) push(g0, mNode(sp, "배우자", "spouse"));
    for (const x of exts(member).filter((x) => x.relation === "배우자")) {
      push(g0, xNode(member.id, x, "배우자", "spouse"));
    }
    // 형제자매: 직접 입력한 형제/자매 + 같은 부친·모친을 공유하는 성도·안 다니는 가족 자동 추론
    //  - 호칭은 성별 기준 형제(남) / 자매(여), 성별을 알 수 없으면 형제자매
    const siblingLabel = (gender?: "남" | "여") =>
      gender === "남" ? "형제" : gender === "여" ? "자매" : "형제자매";
    // 부모: 본인이 부친·모친으로 연결한 성도 + 본인을 자녀로 연결한 성도
    const selfParents = [
      ...linked(member, "부친"),
      ...linked(member, "모친"),
      ...members.filter((p) =>
        p.familyLinks.some((fl) => fl.relation === "자녀" && fl.memberId === member.id)
      ),
    ].filter((p, i, arr) => p.id !== member.id && arr.findIndex((x) => x.id === p.id) === i);
    const siblings: TreeNode[] = [];
    const siblingNames = new Set<string>([member.name.trim()]);
    for (const sib of linked(member, "형제/자매")) {
      const node = mNode(sib, siblingLabel(sib.gender));
      if (node) siblingNames.add(sib.name.trim());
      push(siblings, node);
    }
    for (const p of selfParents) {
      // 그 부모의 자녀로 연결된 성도 + 그 부모를 부친·모친으로 연결한 성도
      const sameParentKids = [
        ...linked(p, "자녀"),
        ...members.filter((m) =>
          m.familyLinks.some(
            (fl) => fl.memberId === p.id && (fl.relation === "부친" || fl.relation === "모친")
          )
        ),
      ];
      for (const sib of sameParentKids) {
        if (sib.id === member.id) continue;
        const node = mNode(sib, siblingLabel(sib.gender));
        if (node) siblingNames.add(sib.name.trim());
        push(siblings, node);
      }
    }
    for (const x of exts(member).filter((x) => x.relation === "형제/자매")) {
      const node = xNode(member.id, x, "형제자매");
      if (node) siblingNames.add(x.name.trim());
      push(siblings, node);
    }
    // 부모가 '안 다니는 가족'으로 기록한 아들·딸 (본인·이미 표시된 형제자매와 같은 이름은 제외)
    for (const p of selfParents) {
      for (const x of exts(p).filter((x) => CHILD_RELATIONS.has(x.relation))) {
        if (siblingNames.has(x.name.trim())) continue;
        const node = xNode(p.id, x, x.relation === "딸" ? "자매" : "형제");
        if (node) siblingNames.add(x.name.trim());
        push(siblings, node);
      }
    }

    // -1세대: 부모 (본인 · 배우자)
    const parents: TreeNode[] = [];
    for (const p of selfParents) push(parents, mNode(p, p.gender === "여" ? "모친" : "부친"));
    for (const x of exts(member).filter((x) => x.relation === "부친" || x.relation === "모친")) {
      push(parents, xNode(member.id, x));
    }
    if (spouse) {
      for (const p of [...linked(spouse, "부친"), ...linked(spouse, "모친")]) {
        push(parents, mNode(p, `배우자 ${p.gender === "여" ? "모친" : "부친"}`));
      }
      for (const x of exts(spouse).filter((x) => x.relation === "부친" || x.relation === "모친")) {
        push(parents, xNode(spouse.id, x, `배우자 ${x.relation}`));
      }
    }

    // -2세대: 조부모
    const grandparents: TreeNode[] = [];
    for (const gp of linked(member, "조부/조모")) {
      push(grandparents, mNode(gp, gp.gender === "여" ? "조모" : "조부"));
    }
    for (const p of selfParents) {
      for (const gp of [...linked(p, "부친"), ...linked(p, "모친")]) {
        push(grandparents, mNode(gp, gp.gender === "여" ? "조모" : "조부"));
      }
      for (const x of exts(p).filter((x) => x.relation === "부친" || x.relation === "모친")) {
        push(grandparents, xNode(p.id, x, x.relation === "모친" ? "조모" : "조부"));
      }
    }

    // +1세대: 자녀 가정 (자녀 + 그 배우자)
    const childUnits: FamilyUnit[] = [];
    const childMembers = [
      ...linked(member, "자녀"),
      ...(spouse ? linked(spouse, "자녀") : []),
    ].filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i);
    const childKeyOfMember = new Map<string, string>(); // memberId → unit key
    const childKeyOfExt = new Map<string, string>(); // ext id → unit key
    for (const c of childMembers) {
      const node = mNode(c, c.gender === "여" ? "딸" : "아들");
      if (!node) continue;
      const unit: FamilyUnit = { key: node.key, nodes: [node] };
      for (const sp of linked(c, "배우자")) {
        push(unit.nodes, mNode(sp, c.gender === "여" ? "사위" : "며느리", "spouse"));
      }
      for (const x of exts(c).filter((x) => x.relation === "배우자")) {
        push(unit.nodes, xNode(c.id, x, c.gender === "여" ? "사위" : "며느리", "spouse"));
      }
      childKeyOfMember.set(c.id, unit.key);
      childUnits.push(unit);
    }
    const ownExts = [...exts(member).map((x) => ({ owner: member.id, x })), ...exts(spouse).map((x) => ({ owner: spouse!.id, x }))];
    for (const { owner, x } of ownExts.filter(({ x }) => CHILD_RELATIONS.has(x.relation))) {
      const node = xNode(owner, x);
      if (!node) continue;
      childKeyOfExt.set(x.id, node.key);
      childUnits.push({ key: node.key, nodes: [node] });
    }
    const findUnitByRef = (ref?: string) => {
      if (!ref) return undefined;
      if (ref.startsWith("member:")) return childKeyOfMember.get(ref.slice(7));
      if (ref.startsWith("ext:")) return childKeyOfExt.get(ref.slice(4));
      return undefined;
    };
    // 사위·며느리(본인 기록) → 연결 기준 자녀 가정 옆
    const looseChildSpouses: TreeNode[] = [];
    for (const { owner, x } of ownExts.filter(({ x }) => CHILD_SPOUSE_RELATIONS.has(x.relation))) {
      const node = xNode(owner, x, x.relation, "spouse");
      if (!node) continue;
      const unitKey = findUnitByRef(x.parentRef);
      const unit = childUnits.find((u) => u.key === unitKey);
      if (unit) unit.nodes.push(node);
      else looseChildSpouses.push(node);
    }
    if (looseChildSpouses.length > 0) {
      childUnits.push({ key: "loose-child-spouse", label: "자녀 배우자", nodes: looseChildSpouses });
    }

    // +2세대: 손주 (부모 가정별 묶음)
    const grandUnits = new Map<string, FamilyUnit>();
    const addGrand = (unitKey: string | undefined, node: TreeNode | null) => {
      if (!node) return;
      const key = unitKey ?? "unlinked";
      const cur = grandUnits.get(key);
      if (cur) cur.nodes.push(node);
      else grandUnits.set(key, { key, nodes: [node] });
    };
    for (const c of childMembers) {
      const unitKey = childKeyOfMember.get(c.id);
      for (const gc of linked(c, "자녀")) {
        addGrand(unitKey, mNode(gc, gc.gender === "여" ? "손녀" : "손자"));
      }
      for (const x of exts(c).filter((x) => CHILD_RELATIONS.has(x.relation))) {
        addGrand(unitKey, xNode(c.id, x, x.relation === "딸" ? "손녀" : "손자"));
      }
    }
    // 등록 손주: 조부/조모로 나를(또는 배우자를) 연결한 성도
    for (const m of members) {
      const isGrand = m.familyLinks.some(
        (fl) =>
          fl.relation === "조부/조모" &&
          (fl.memberId === member.id || (spouse && fl.memberId === spouse.id))
      );
      if (!isGrand) continue;
      const parentChild = childMembers.find((c) =>
        m.familyLinks.some(
          (fl) => fl.memberId === c.id && (fl.relation === "부친" || fl.relation === "모친")
        )
      );
      addGrand(
        parentChild ? childKeyOfMember.get(parentChild.id) : undefined,
        mNode(m, m.gender === "여" ? "손녀" : "손자")
      );
    }
    for (const { owner, x } of ownExts.filter(({ x }) => GRANDCHILD_RELATIONS.has(x.relation))) {
      addGrand(findUnitByRef(x.parentRef), xNode(owner, x));
    }
    const unitTitle = (key: string) => {
      const unit = childUnits.find((u) => u.key === key);
      const head = unit?.nodes[0];
      if (!head) return "부모 미지정";
      const name = head.kind === "member" ? head.member.name : head.ext.name;
      return `${name} 가정`;
    };
    const grandList: FamilyUnit[] = Array.from(grandUnits.values()).map((u) => ({
      ...u,
      label: u.key === "unlinked" ? "부모 미지정" : unitTitle(u.key),
    }));

    // 기타
    const others: TreeNode[] = [];
    for (const o of linked(member, "기타")) push(others, mNode(o, "기타"));
    for (const x of exts(member).filter((x) => x.relation === "기타")) push(others, xNode(member.id, x));

    return {
      grandparents,
      parents,
      g0,
      siblings,
      childUnits,
      grandList,
      others,
      spouse,
      childMembers,
    };
  }, [member, members]);

  // 외부 헌금자 연결 가족 (참고용) — 이 성도 또는 그 카드 주인에게 연결된 외부 헌금자를
  // 안 다니는 가족 카드와 짝지음: ① 카드 직접 연결(linkedExternalFamilyId) ② 같은 이름
  const donorLinks = useMemo(() => {
    const allNodes: TreeNode[] = [
      ...tree.grandparents,
      ...tree.parents,
      ...tree.g0,
      ...tree.siblings,
      ...tree.childUnits.flatMap((u) => u.nodes),
      ...tree.grandList.flatMap((u) => u.nodes),
      ...tree.others,
    ];
    const extNodes = allNodes.filter(
      (n): n is Extract<TreeNode, { kind: "external" }> => n.kind === "external"
    );
    const memberById = new Map(members.map((m) => [m.id, m]));
    const byCard = new Map<string, ExternalDonor>(); // 카드 key → 외부 헌금자
    const matched = new Set<string>();
    const relevant = externalDonors.filter(
      (d) => d.linkedMemberId && memberById.has(d.linkedMemberId)
    );
    for (const n of extNodes) {
      const direct = relevant.find((d) => d.linkedExternalFamilyId === n.ext.id);
      const byName =
        direct ??
        relevant.find(
          (d) =>
            !matched.has(d.id) &&
            (d.linkedMemberId === member.id || d.linkedMemberId === n.ownerId) &&
            d.name.trim() === n.ext.name.trim()
        );
      if (byName) {
        byCard.set(n.key, byName);
        matched.add(byName.id);
      }
    }
    const unmatched = relevant.filter(
      (d) => d.linkedMemberId === member.id && !matched.has(d.id)
    );
    return { byCard, unmatched };
  }, [tree, externalDonors, members, member.id]);

  const parentOptions: ParentOption[] = useMemo(() => {
    const opts: ParentOption[] = [{ value: `member:${member.id}`, label: `${member.name} (본인)` }];
    if (tree.spouse) {
      opts.push({ value: `member:${tree.spouse.id}`, label: `${tree.spouse.name} (배우자)` });
    }
    for (const u of tree.childUnits) {
      const head = u.nodes[0];
      if (!head || u.key === "loose-child-spouse") continue;
      if (head.kind === "member") {
        opts.push({ value: `member:${head.member.id}`, label: `${head.member.name} (${head.relationLabel})` });
      } else {
        opts.push({ value: `ext:${head.ext.id}`, label: `${head.ext.name} (${head.ext.relation} · ${head.ext.faith})` });
      }
    }
    return opts;
  }, [member, tree]);

  /** 점선 카드 배지 — 클릭 시 타교회·미출석·비신자 원클릭 선택 (카드 클릭과 분리) */
  const renderFaithBadge = (
    key: string,
    faith: ExternalFaithStatus,
    onPick: (f: ExternalFaithStatus) => void
  ) => {
    const open = badgeMenu === key;
    return (
      <span
        ref={open ? (el) => { badgeMenuRef.current = el; } : undefined}
        className="relative shrink-0"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setBadgeMenu(open ? null : key);
          }}
          aria-haspopup="menu"
          aria-expanded={open}
          title={`${faith} · 눌러서 상태 바꾸기`}
          className={`text-[10px] font-bold px-1.5 rounded border leading-4 hover:ring-2 hover:ring-slate-300/60 ${FAITH_BADGE_STYLES[faith]}`}
        >
          {faith} ▾
        </button>
        {open && (
          <span
            role="menu"
            className="absolute right-0 top-[calc(100%+4px)] z-30 flex flex-col gap-1 p-1.5 rounded-xl border border-slate-300 bg-white shadow-lg min-w-[84px]"
          >
            {TREE_QUICK_FAITH_STATUSES.map((f) => (
              <button
                key={f}
                type="button"
                role="menuitemradio"
                aria-checked={f === faith}
                onClick={(e) => {
                  e.stopPropagation();
                  if (f !== faith) onPick(f);
                  setBadgeMenu(null);
                }}
                className={`text-[11px] font-bold px-2 py-1 rounded-lg border text-left whitespace-nowrap ${
                  f === faith
                    ? `${FAITH_BADGE_STYLES[f]} ring-2 ring-slate-400/40`
                    : "border-transparent text-slate-600 hover:bg-slate-50"
                }`}
              >
                {f === faith ? "✓ " : ""}
                {f}
              </button>
            ))}
          </span>
        )}
      </span>
    );
  };

  const cardKeyHandler =
    (fn: () => void) => (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fn();
      }
    };

  const renderCard = (node: TreeNode) => {
    if (node.kind === "member") {
      const m = node.member;
      const deceased = m.status === "소천";
      const age = getMemberAgeLabel(m);
      const treeFaith = node.tone === "self" ? null : getMemberTreeFaith(m);
      if (treeFaith) {
        // 이명/휴적 · 미정착 성도 → 안 다니는 가족과 같은 점선 카드 (클릭 시 목회노트 이동은 유지)
        const go = () => onSelectMember(m.id);
        return (
          <div
            key={node.key}
            role="button"
            tabIndex={0}
            onClick={go}
            onKeyDown={cardKeyHandler(go)}
            title={`${m.name} 목회노트 열기 (교적: ${getMemberStatusLabel(m.status)})`}
            className={`w-[148px] sm:w-[168px] shrink-0 rounded-xl px-2.5 py-2 flex items-center gap-2 text-left cursor-pointer border border-dashed border-stone-300 bg-stone-50 hover:bg-stone-100/80 transition-colors ${
              node.tone === "spouse" ? "border-t-4 border-t-rose-200" : ""
            }`}
          >
            <span className="opacity-80">
              <MemberAvatar member={m} size="md" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1">
                <span className="text-[10.5px] font-bold text-stone-400 leading-4 truncate">
                  {node.relationLabel}
                </span>
                {renderFaithBadge(node.key, treeFaith, (f) =>
                  onChangeMemberTreeStatus(m.id, f)
                )}
              </span>
              <span className="block text-[13px] font-extrabold truncate leading-5 text-stone-800">
                {m.name}
              </span>
              <span className="block text-[11px] text-stone-500 truncate leading-4 tabular-nums">
                {[formatMemberRole(m), age].filter(Boolean).join(" · ") || " "}
              </span>
            </span>
          </div>
        );
      }
      const toneCls =
        node.tone === "self"
          ? "border-2 border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-600/15"
          : deceased
          ? "border border-slate-300 bg-slate-100 text-slate-500"
          : node.tone === "spouse"
          ? "border border-slate-300 border-t-4 border-t-rose-300 bg-white hover:border-slate-400"
          : "border border-slate-300 bg-white hover:border-teal-400";
      return (
        <button
          key={node.key}
          type="button"
          onClick={() => node.tone !== "self" && onSelectMember(m.id)}
          title={node.tone === "self" ? undefined : `${m.name} 목회노트 열기`}
          className={`w-[148px] sm:w-[168px] shrink-0 rounded-xl px-2.5 py-2 flex items-center gap-2 text-left transition-colors ${toneCls} ${
            node.tone === "self" ? "cursor-default" : "cursor-pointer"
          }`}
        >
          <span className={deceased ? "grayscale opacity-70" : ""}>
            <MemberAvatar member={m} size="md" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10.5px] font-bold text-slate-400 leading-4">
              {node.relationLabel}
            </span>
            <span
              className={`block text-[13px] font-extrabold truncate leading-5 ${
                deceased ? "text-slate-500" : "text-slate-900"
              }`}
            >
              {deceased ? `故 ${m.name}` : m.name}
            </span>
            <span className="block text-[11px] text-slate-500 truncate leading-4 tabular-nums">
              {[formatMemberRole(m), age].filter(Boolean).join(" · ")}
            </span>
          </span>
        </button>
      );
    }
    const x = node.ext;
    const age = ageFromBirthYear(x.birthYear);
    const edit = () => setDialog({ ownerId: node.ownerId, entry: x });
    return (
      <div
        key={node.key}
        role="button"
        tabIndex={0}
        onClick={edit}
        onKeyDown={cardKeyHandler(edit)}
        title="클릭하여 수정 · 삭제"
        className={`w-[148px] sm:w-[168px] shrink-0 rounded-xl px-2.5 py-2 text-left cursor-pointer border border-dashed border-stone-300 bg-stone-50 hover:bg-stone-100/80 transition-colors ${
          node.tone === "spouse" ? "border-t-4 border-t-rose-200" : ""
        }`}
      >
        <span className="flex items-center justify-between gap-1">
          <span className="text-[10.5px] font-bold text-stone-400 leading-4 truncate">
            {node.relationLabel}
          </span>
          {renderFaithBadge(node.key, x.faith, (f) =>
            onUpsertExternal(node.ownerId, { ...x, faith: f })
          )}
        </span>
        <span className="flex items-center gap-1 min-w-0">
          <span className="block text-[13px] font-extrabold text-stone-800 truncate leading-5">
            {x.name}
          </span>
          {donorLinks.byCard.has(node.key) && (
            <span
              title="외부 헌금자 주소록에 등록된 가족 (참고) · 헌금·기부금 영수증은 본인 명의로 따로 관리"
              className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-bold px-1 rounded border leading-4 bg-violet-50/80 text-violet-700 border-violet-200"
            >
              <HandCoins className="w-2.5 h-2.5" />
              헌금자
            </span>
          )}
        </span>
        <span className="block text-[11px] text-stone-500 truncate leading-4 tabular-nums">
          {[age !== null ? `${age}세` : null, x.memo].filter(Boolean).join(" · ") || " "}
        </span>
      </div>
    );
  };

  const connector = <div className="mx-auto w-px h-4 bg-slate-300" aria-hidden />;

  const renderBand = (label: string, body: React.ReactNode, empty: boolean) => (
    <div className={`rounded-2xl border px-3 py-2.5 ${empty ? "border-dashed border-slate-200 bg-white/50" : "border-slate-200 bg-white"}`}>
      <p className="text-[11px] font-extrabold text-slate-400 mb-1.5">{label}</p>
      {empty ? <p className="text-[11px] text-slate-300 py-1">연결된 가족 없음</p> : body}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-2xl border border-slate-300 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">신앙 가계도</h3>
              <p className="text-xs text-slate-500">
                조부모 → 부모 → 본인·배우자 → 자녀 → 손주 (등록 성도 카드를 누르면 그 성도로 이동)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDialog({ ownerId: member.id, entry: null })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-stone-400 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700"
          >
            <UserPlus className="w-3.5 h-3.5" />
            안 다니는 가족 추가
          </button>
        </div>

        {/* 범례 */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-3 rounded border-2 border-emerald-600 bg-emerald-50" />본인
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-3 rounded border border-slate-300 border-t-[3px] border-t-rose-300 bg-white" />배우자
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-3 rounded border border-slate-400 bg-white" />우리 교회 성도
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-3 rounded border border-slate-300 bg-slate-200" />소천(故)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-3 rounded border border-dashed border-stone-400 bg-stone-50" />
            안 다니는 가족 · 이명/휴적 · 미정착 (배지를 눌러 타교회 · 미출석 · 비신자 변경)
          </span>
        </div>
      </div>

      <div className="space-y-0">
        {tree.grandparents.length > 0 && (
          <>
            {renderBand(
              "조부모",
              <div className="flex flex-wrap justify-center gap-2">{tree.grandparents.map(renderCard)}</div>,
              false
            )}
            {connector}
          </>
        )}
        {renderBand(
          "부모",
          <div className="flex flex-wrap justify-center gap-2">{tree.parents.map(renderCard)}</div>,
          tree.parents.length === 0
        )}
        {connector}

        {renderBand(
          "본인 · 배우자 · 형제자매",
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {/* [본인 + 배우자] 묶음 */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {tree.g0.map(renderCard)}
            </div>
            {tree.siblings.length > 0 && (
              <>
                {/* 얇은 세로 구분선 + 간격으로 [형제자매] 묶음과 구분 */}
                <span className="hidden sm:block self-stretch w-px bg-slate-300" aria-hidden />
                <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-1.5">
                  <p className="w-full text-[10.5px] font-bold text-slate-400 px-1">형제자매</p>
                  {tree.siblings.map(renderCard)}
                </div>
              </>
            )}
          </div>,
          false
        )}
        {connector}

        {renderBand(
          "자녀",
          <div className="flex flex-wrap justify-center gap-2">
            {tree.childUnits.map((u) => (
              <div
                key={u.key}
                className="rounded-xl bg-slate-50 border border-slate-200 p-1.5 flex flex-wrap gap-1.5"
              >
                {u.label && (
                  <p className="w-full text-[10.5px] font-bold text-slate-400 px-1">{u.label}</p>
                )}
                {u.nodes.map(renderCard)}
              </div>
            ))}
          </div>,
          tree.childUnits.length === 0
        )}

        {tree.grandList.length > 0 && (
          <>
            {connector}
            {renderBand(
              "손주",
              <div className="flex flex-wrap justify-center gap-2">
                {tree.grandList.map((u) => (
                  <div
                    key={u.key}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-1.5 flex flex-wrap gap-1.5"
                  >
                    <p className="w-full text-[10.5px] font-bold text-slate-400 px-1">↳ {u.label}</p>
                    {u.nodes.map(renderCard)}
                  </div>
                ))}
              </div>,
              false
            )}
          </>
        )}

        {tree.others.length > 0 && (
          <div className="pt-3">
            {renderBand(
              "기타 가족",
              <div className="flex flex-wrap justify-center gap-2">{tree.others.map(renderCard)}</div>,
              false
            )}
          </div>
        )}

        {donorLinks.unmatched.length > 0 && (
          <div className="pt-3">
            <div className="rounded-2xl border border-dashed border-violet-200 bg-violet-50/30 px-3 py-2.5 space-y-1.5">
              <p className="text-[11px] font-extrabold text-violet-500 flex items-center gap-1">
                <HandCoins className="w-3 h-3" />
                외부 헌금자로 연결된 가족 (참고)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {donorLinks.unmatched.map((d) => (
                  <span
                    key={d.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-2 py-1 text-[12px]"
                  >
                    <span className="font-bold text-slate-800">{d.name}</span>
                    <span className="text-slate-500">{d.linkedRelation ?? "가족"}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDialog({
                          ownerId: member.id,
                          entry: null,
                          linkDonorId: d.id,
                          preset: {
                            name: d.name,
                            relation: relationToFamilyTree(d.linkedRelation),
                            faith: "미등록",
                            memo: "외부 헌금자",
                          },
                        })
                      }
                      className="text-[11px] font-bold text-violet-700 hover:underline"
                    >
                      가계도에 추가
                    </button>
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                외부 헌금자 주소록에서 이 성도와 연결한 분입니다. 헌금·기부금 영수증은 성도와 합치지 않고
                본인 명의로 따로 관리됩니다.
              </p>
            </div>
          </div>
        )}
      </div>

      <ExternalFamilyDialog
        open={dialog !== null}
        initial={dialog?.entry ?? null}
        preset={dialog?.preset ?? null}
        parentOptions={parentOptions}
        onClose={() => setDialog(null)}
        onSave={(entry) => {
          if (dialog) {
            onUpsertExternal(dialog.ownerId, entry);
            if (dialog.linkDonorId) onLinkDonorFamily?.(dialog.linkDonorId, entry.id);
          }
          setDialog(null);
        }}
        onDelete={(id) => {
          if (dialog) onDeleteExternal(dialog.ownerId, id);
          setDialog(null);
        }}
      />
    </div>
  );
}
