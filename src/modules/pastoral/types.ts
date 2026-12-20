export type VisitationType = "가정" | "병원" | "밖" | "교회" | "전화";

export interface VisitationRecord {
  id: string;
  memberId: string;
  date: string; // YYYY-MM-DD
  type: VisitationType;
  memo: string;
  pinned?: boolean; // 중요 심방 메모 / 기도제목 상단 핀 고정
  createdAt: string;
}

export const VISITATION_TYPES: {
  type: VisitationType;
  label: string;
  badgeClass: string;
  activeClass: string;
}[] = [
  {
    type: "가정",
    label: "가정",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    activeClass: "bg-emerald-600 text-white border-emerald-600",
  },
  {
    type: "병원",
    label: "병원",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    activeClass: "bg-rose-600 text-white border-rose-600",
  },
  {
    type: "밖",
    label: "밖",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  {
    type: "교회",
    label: "교회",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    activeClass: "bg-blue-600 text-white border-blue-600",
  },
  {
    type: "전화",
    label: "전화",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    activeClass: "bg-slate-700 text-white border-slate-700",
  },
];
