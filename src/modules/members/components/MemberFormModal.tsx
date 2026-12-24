"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Check,
  UserPlus,
  UserPen,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Info,
  Camera,
  AlertTriangle,
} from "lucide-react";
import {
  BAPTISM_TYPES,
  FAMILY_RELATIONS,
  MEMBER_STATUSES,
  getMemberStatusLabel,
  NEWCOMER_STAGES,
  type BaptismType,
  type CalendarType,
  type FamilyLink,
  type FamilyRelation,
  type Gender,
  type ManualTrainingRecord,
  type Member,
  type MemberRole,
  type MemberStatus,
  type NewcomerStage,
} from "../types";
import {
  isNewcomerTeamGroup,
  type CellGroup,
  type MinistryTeam,
} from "@/modules/groups";
import {
  getTodayISO,
  useChurchStore,
  type MemberUpsertPayload,
} from "@/lib/mock-store";
import {
  canRetireFromRole,
  formatMemberRole,
  getMemberRoleOptions,
  isClergyRole,
  retiredRoleName,
  PASTOR_FAMILY_LABEL,
} from "../roles";
import { resizeMemberPhotoToDataUrl } from "@/lib/image-utils";
import { matchKoreanSearch } from "@/lib/korean-search";
import { useCloseOnBack } from "@/lib/use-close-on-back";
import { MemberAvatar } from "./MemberAvatar";
import { PhoneInput } from "@/components/PhoneInput";
import { DateTextField } from "@/components/DateTextField";
import {
  finishDateTyping,
  formatDateTyping,
  isCompleteDate,
} from "@/lib/date-input";
import { ignoreEnterSubmit } from "@/lib/form-keys";
import type { ExternalFamilyMember } from "../types";
import {
  ExternalFamilyDialog,
  FAITH_BADGE_STYLES,
  externalFamilyLabel,
} from "./ExternalFamilyEditor";
import {
  FamilyAddressDialog,
  getFamilyAddressChoices,
  type FamilyAddressChoice,
} from "./FamilyAddressDialog";
import {
  formatResidentIdInput,
  isValidResidentIdInput,
  maskResidentId,
  normalizeResidentId,
} from "../resident-id";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { YoramSessionCut } from "@/modules/yoram/components/YoramSessionCut";

const YORAM_DEFAULT = { visible: true, photo: true, phone: true, address: true };

/** 성도 정보 수정에서 상세 정보를 마지막에 펼쳐 두었는지 (이 기기에만 기억) */
const DETAILS_OPEN_STORAGE_KEY = "church-admin-member-details-open";

function readDetailsOpen(): boolean {
  try {
    return window.localStorage.getItem(DETAILS_OPEN_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

interface MemberFormModalProps {
  isOpen: boolean;
  editingMember: Member | null;
  allMembers: Member[];
  cellGroups: CellGroup[];
  ministryTeams: MinistryTeam[];
  onClose: () => void;
  onSave: (payload: MemberUpsertPayload, editingId?: string) => void;
  onDelete?: (memberId: string) => void;
  onSyncFamilyAddress?: (familyMemberIds: string[], address: string) => void;
  /** 생년월일을 채우러 온 화면처럼, 상세 정보를 늘 펼친 채로 열어야 할 때 */
  startWithDetails?: boolean;
}

export function MemberFormModal({
  isOpen,
  editingMember,
  allMembers,
  cellGroups,
  ministryTeams,
  onClose,
  onSave,
  onDelete,
  onSyncFamilyAddress,
  startWithDetails = false,
}: MemberFormModalProps) {
  useCloseOnBack(isOpen, onClose);
  const tx = useLabelText();
  const { settings, access } = useChurchStore();
  const newcomerTeamName = cellGroups.find((g) => isNewcomerTeamGroup(g))?.name;
  const firstRegularGroupId =
    cellGroups.find((g) => !isNewcomerTeamGroup(g))?.id ??
    cellGroups[0]?.id ??
    "";

  // 기본 정보
  const [name, setName] = useState("");
  const [gender, setGender] = useState<Gender>("남");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<MemberRole>("성도");
  const [isRetired, setIsRetired] = useState(false);
  const [registeredDate, setRegisteredDate] = useState(getTodayISO);
  const [referrer, setReferrer] = useState("");
  const [referrerFocused, setReferrerFocused] = useState(false);
  const [status, setStatus] = useState<MemberStatus>("출석");
  const [newcomerStage, setNewcomerStage] = useState<NewcomerStage>("진행중");
  const [cellGroupId, setCellGroupId] = useState(firstRegularGroupId);
  const [ministryTeamIds, setMinistryTeamIds] = useState<string[]>([]);
  const [deceasedDate, setDeceasedDate] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    undefined
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  // 모바일 요람 공개 설정 (기본 모두 공개)
  const [yoram, setYoram] = useState(YORAM_DEFAULT);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // 상세 정보 (접기/펼치기)
  const [showDetails, setShowDetails] = useState(false);
  const [household, setHousehold] = useState("");
  const [householdAutoFilled, setHouseholdAutoFilled] = useState(false);
  const [birthDate, setBirthDate] = useState("");
  const [birthCalendar, setBirthCalendar] = useState<CalendarType>("양력");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  // 주민등록번호: 저장값은 화면에 마스킹만 표시, 새로 입력할 때만 원문 입력칸을 엶
  const [storedResidentId, setStoredResidentId] = useState("");
  const [residentIdEditing, setResidentIdEditing] = useState(false);
  const [residentIdDraft, setResidentIdDraft] = useState("");
  const [baptismType, setBaptismType] = useState<BaptismType>("미세례");
  const [baptismDate, setBaptismDate] = useState("");
  const [familyLinks, setFamilyLinks] = useState<FamilyLink[]>([]);
  const [externalFamily, setExternalFamily] = useState<ExternalFamilyMember[]>([]);
  const [externalDialog, setExternalDialog] = useState<{
    entry: ExternalFamilyMember | null;
  } | null>(null);
  const [manualTrainings, setManualTrainings] = useState<
    ManualTrainingRecord[]
  >([]);

  const [newFamilyMemberId, setNewFamilyMemberId] = useState("");
  const [familyQuery, setFamilyQuery] = useState("");
  const [familySuggestOpen, setFamilySuggestOpen] = useState(false);
  const [familyIdx, setFamilyIdx] = useState(0);
  const [newFamilyRelation, setNewFamilyRelation] =
    useState<FamilyRelation>("배우자");

  const [newTrainingTitle, setNewTrainingTitle] = useState("");
  const [newTrainingYear, setNewTrainingYear] = useState(
    String(new Date().getFullYear())
  );
  // 집주소를 바꿔 저장할 때 가족 주소도 바꿀지 묻는 동안, 저장할 내용을 잠시 들고 있음
  const [addressConfirm, setAddressConfirm] = useState<{
    payload: MemberUpsertPayload;
    choices: FamilyAddressChoice[];
  } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // 저장을 막은 이유 (저장 버튼 바로 위에 표시)
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (editingMember) {
      setName(editingMember.name);
      setGender(editingMember.gender);
      setPhone(editingMember.phone);
      setRole(editingMember.role);
      setIsRetired(editingMember.isRetired === true);
      // 비워 둔 등록일은 다시 열어도 빈 칸 유지 (오늘 날짜로 되살리지 않음, 4-2.32)
      setRegisteredDate(editingMember.registeredDate ?? "");
      setReferrer(editingMember.referrer || "");
      setStatus(editingMember.status);
      setNewcomerStage(editingMember.newcomerStage || "진행중");
      setCellGroupId(
        editingMember.status === "출석"
          ? editingMember.cellGroupId || "" // 미배정 출석(교역자·자녀 등)은 미배정 유지
          : editingMember.status === "장결자"
          ? editingMember.previousGroupId || "" // 장결자 소속 목장 (없으면 소속 목장 없음)
          : editingMember.cellGroupId ||
              editingMember.previousGroupId ||
              firstRegularGroupId
      );
      setMinistryTeamIds(editingMember.ministryTeamIds);
      setDeceasedDate(editingMember.deceasedDate || "");
      setPhotoDataUrl(editingMember.photoDataUrl);
      setYoram({
        visible: editingMember.yoramVisible !== false,
        photo: editingMember.yoramPhotoVisible !== false,
        phone: editingMember.yoramPhoneVisible !== false,
        address: editingMember.yoramAddressVisible !== false,
      });
      setPhotoError(null);
      setHousehold(editingMember.household || "");
      setBirthDate(editingMember.birthDate || "");
      setBirthCalendar(editingMember.birthCalendar || "양력");
      setEmail(editingMember.email || "");
      setAddress(editingMember.address || "");
      setStoredResidentId(editingMember.residentId || "");
      setBaptismType(editingMember.baptismType || "미세례");
      setBaptismDate(editingMember.baptismDate || "");
      setFamilyLinks(editingMember.familyLinks || []);
      setManualTrainings(editingMember.manualTrainings || []);
      setExternalFamily(editingMember.externalFamily || []);
      // 기존 성도 수정: 마지막에 펼쳐 두었으면 펼친 채로, 접어 두었으면 접은 채로 시작
      setShowDetails(startWithDetails || readDetailsOpen());
    } else {
      setName("");
      setGender("남");
      setPhone("");
      setRole("성도");
      setIsRetired(false);
      setRegisteredDate(getTodayISO());
      setReferrer("");
      setStatus("출석");
      setNewcomerStage("진행중");
      setCellGroupId(firstRegularGroupId);
      setMinistryTeamIds([]);
      setDeceasedDate("");
      setPhotoDataUrl(undefined);
      setPhotoError(null);
      setYoram(YORAM_DEFAULT);
      setHousehold("");
      setBirthDate("");
      setBirthCalendar("양력");
      setEmail("");
      setAddress("");
      setStoredResidentId("");
      setBaptismType("미세례");
      setBaptismDate("");
      setFamilyLinks([]);
      setManualTrainings([]);
      setExternalFamily([]);
      setShowDetails(false);
    }
    setResidentIdEditing(false);
    setResidentIdDraft("");
    setHouseholdAutoFilled(false);
    setNewFamilyMemberId("");
    setFamilyQuery("");
    setFamilySuggestOpen(false);
    setNewTrainingTitle("");
    setAddressConfirm(null);
    setShowDeleteConfirm(false);
    setSaveError(null);
    setReferrerFocused(false);
  }, [editingMember, isOpen, firstRegularGroupId, startWithDetails]);

  // 막혔던 칸을 고치면 안내를 바로 지움
  useEffect(() => {
    setSaveError(null);
  }, [birthDate, birthCalendar, registeredDate, deceasedDate, residentIdDraft, status]);

  if (!isOpen) return null;

  const toggleTeam = (teamId: string) => {
    setMinistryTeamIds((prev) =>
      prev.includes(teamId)
        ? prev.filter((id) => id !== teamId)
        : [...prev, teamId]
    );
  };

  const availableFamilyCandidates = allMembers.filter(
    (m) =>
      m.id !== editingMember?.id &&
      !familyLinks.some((fl) => fl.memberId === m.id)
  );

  // 가족 연동 자동완성 후보 (이름·초성, 이름 앞부분 일치 우선)
  const familyQueryTrim = familyQuery.trim();
  const familyMatches: Member[] = !familyQueryTrim
    ? []
    : availableFamilyCandidates
        .filter((m) => matchKoreanSearch(m.name, familyQueryTrim))
        .sort((a, b) => {
          const aStart = a.name.startsWith(familyQueryTrim) ? 0 : 1;
          const bStart = b.name.startsWith(familyQueryTrim) ? 0 : 1;
          return aStart - bStart || a.name.localeCompare(b.name, "ko");
        })
        .slice(0, 12);
  const pickFamilyCandidate = (cand: Member | undefined) => {
    if (!cand) return;
    setNewFamilyMemberId(cand.id);
    setFamilyQuery(cand.status === "소천" ? `故 ${cand.name}` : cand.name);
    setFamilySuggestOpen(false);
  };

  // 가족 연동 시 세대 묶음이 비어 있으면 연결된 가족의 세대명을 자동 채움
  const handleAddFamilyLink = () => {
    if (!newFamilyMemberId) return;
    const targetMember = allMembers.find((m) => m.id === newFamilyMemberId);
    setFamilyLinks((prev) => [
      ...prev,
      { memberId: newFamilyMemberId, relation: newFamilyRelation },
    ]);
    if (!household.trim() && targetMember?.household) {
      setHousehold(targetMember.household);
      setHouseholdAutoFilled(true);
      setTimeout(() => setHouseholdAutoFilled(false), 3000);
    }
    setNewFamilyMemberId("");
    setFamilyQuery("");
  };

  const handleRemoveFamilyLink = (targetId: string) => {
    setFamilyLinks((prev) => prev.filter((fl) => fl.memberId !== targetId));
  };

  const handleAddTraining = () => {
    if (!newTrainingTitle.trim()) return;
    setManualTrainings((prev) => [
      {
        id: `tr-${Date.now()}`,
        title: newTrainingTitle.trim(),
        year: newTrainingYear.trim() || String(new Date().getFullYear()),
      },
      ...prev,
    ]);
    setNewTrainingTitle("");
  };

  const handleRemoveTraining = (id: string) => {
    setManualTrainings((prev) => prev.filter((t) => t.id !== id));
  };

  const toggleDetails = () => {
    const next = !showDetails;
    setShowDetails(next);
    if (!editingMember) return; // 새 성도 등록은 늘 접은 채로 시작
    try {
      window.localStorage.setItem(DETAILS_OPEN_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // 저장 공간을 쓸 수 없으면 다음에 접은 채로 시작
    }
  };

  // 접어 두어도 무엇이 적혀 있는지 보이도록 제목 아래에 표시 (빈 항목은 흐리게)
  const familyCount = familyLinks.length + externalFamily.length;
  const detailSummary: { label: string; filled: string }[] = [
    { label: "생년월일", filled: birthDate && `생년월일 ${birthDate} ${birthCalendar}` },
    { label: "이메일", filled: email.trim() && "이메일 있음" },
    { label: "주소", filled: address.trim() && "주소 있음" },
    { label: "세례", filled: baptismType !== "미세례" ? baptismType : "" },
    { label: "가족", filled: familyCount > 0 ? `가족 ${familyCount}명` : "" },
    {
      label: "양육이력",
      filled: manualTrainings.length > 0 ? `양육이력 ${manualTrainings.length}건` : "",
    },
  ];

  const isArchivedStatus =
    status === "소천" ||
    status === "이명/휴적" ||
    status === "미정착(방문종료)";

  const handlePhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoError(null);
    try {
      const resized = await resizeMemberPhotoToDataUrl(file);
      setPhotoDataUrl(resized);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : "사진 처리 중 오류가 발생했습니다."
      );
    }
  };

  const referrerSuggestions = referrer.trim()
    ? allMembers
        .filter(
          (m) =>
            m.id !== editingMember?.id &&
            m.status !== "소천" &&
            matchKoreanSearch(m.name, referrer.trim())
        )
        .slice(0, 6)
    : [];

  const residentIdDraftInvalid =
    residentIdDraft.trim() !== "" && !isValidResidentIdInput(residentIdDraft);
  const showResidentIdInput = residentIdEditing || !storedResidentId;
  const retirable = canRetireFromRole(role);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    if (!name.trim()) return;
    // 원래 저장돼 있던 값을 그대로 둔 경우는 형식이 달라도 막지 않음
    const isBadDate = (value: string, saved: string | undefined, lunar = false) =>
      value !== "" && value !== (saved ?? "") && !isCompleteDate(value, lunar);
    const nextBirthDate = finishDateTyping(birthDate);
    const nextRegisteredDate = finishDateTyping(registeredDate);
    const nextDeceasedDate = finishDateTyping(deceasedDate);
    const stopSaving = (message: string, fieldId: string) => {
      setSaveError(message);
      // 접혀 있던 상세 정보가 펼쳐진 뒤 그 칸으로 이동
      window.setTimeout(() => document.getElementById(fieldId)?.focus(), 0);
    };
    if (isBadDate(nextRegisteredDate, editingMember?.registeredDate)) {
      stopSaving("등록일을 다시 확인해 주세요.", "member-registered-date");
      return;
    }
    if (
      status === "소천" &&
      isBadDate(nextDeceasedDate, editingMember?.deceasedDate)
    ) {
      stopSaving("소천일을 다시 확인해 주세요.", "member-deceased-date");
      return;
    }
    if (
      isBadDate(nextBirthDate, editingMember?.birthDate, birthCalendar === "음력")
    ) {
      setShowDetails(true);
      stopSaving("생년월일을 다시 확인해 주세요.", "member-birth-date");
      return;
    }
    if (residentIdDraftInvalid) {
      setShowDetails(true);
      stopSaving("주민등록번호를 다시 확인해 주세요.", "member-resident-id");
      return;
    }
    // 설정한 적 없는 기존 성도는 공개 그대로 저장하면 빈 값을 유지 (불필요한 데이터 변경 방지)
    const yoramValue = (prev: boolean | undefined, next: boolean) =>
      editingMember && prev === undefined && next ? undefined : next;
    const nextResidentId =
      normalizeResidentId(residentIdDraft) ||
      normalizeResidentId(storedResidentId);

    const payload: MemberUpsertPayload = {
      name: name.trim(),
      gender,
      phone: phone.trim(),
      role,
      // 은퇴 표시: 체크한 성도만 저장 (은퇴가 없는 직분이면 남기지 않음)
      isRetired: isRetired && canRetireFromRole(role) ? true : undefined,
      // 날짜를 지우면 빈 값 그대로 저장 → 로컬·클라우드 모두 비워짐
      registeredDate: nextRegisteredDate,
      referrer: referrer.trim() || undefined,
      status,
      newcomerStage: status === "새가족" ? newcomerStage : undefined,
      cellGroupId:
        status === "출석" && !isClergyRole(role, settings) ? cellGroupId : "",
      previousGroupId:
        status === "장결자" && !isClergyRole(role, settings)
          ? cellGroupId // 장결자도 소속 목장 지정·유지 (빈 값 = 소속 목장 없음)
          : status === "장결자" ||
            status === "해외·기타" ||
            status === "소천" ||
            status === "이명/휴적"
          ? editingMember?.previousGroupId ||
            editingMember?.cellGroupId ||
            cellGroupId
          : editingMember?.previousGroupId,
      ministryTeamIds,
      // 소천일: 비운 값은 그대로 빈 값 저장 (오늘·기존 날짜로 되살리지 않음, 4-2.35)
      //  — 새로 소천으로 바꿀 때는 상태 버튼을 누르는 순간 오늘 날짜를 미리 채워 둠
      deceasedDate: status === "소천" ? nextDeceasedDate || undefined : undefined,
      photoDataUrl,
      yoramVisible: yoramValue(editingMember?.yoramVisible, yoram.visible),
      yoramPhotoVisible: yoramValue(editingMember?.yoramPhotoVisible, yoram.photo),
      yoramPhoneVisible: yoramValue(editingMember?.yoramPhoneVisible, yoram.phone),
      yoramAddressVisible: yoramValue(
        editingMember?.yoramAddressVisible,
        yoram.address
      ),
      household: household.trim() || `${name.trim()} 가정`,
      birthDate: nextBirthDate || undefined,
      birthCalendar,
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      residentId: nextResidentId,
      baptismType,
      baptismDate: baptismDate.trim() || undefined,
      familyLinks,
      manualTrainings,
      externalFamily: externalFamily.length > 0 ? externalFamily : undefined,
    };

    const choices = getFamilyAddressChoices(
      editingMember,
      address,
      familyLinks,
      allMembers
    );
    if (choices.length > 0) {
      setAddressConfirm({ payload, choices });
      return;
    }
    finishSave(payload, []);
  };

  /** 저장하고 닫기. 가족 주소는 확인 창에서 고른 사람만 함께 바꿉니다. */
  const finishSave = (payload: MemberUpsertPayload, familyIds: string[]) => {
    onSave(payload, editingMember?.id);
    if (familyIds.length > 0) {
      onSyncFamilyAddress?.(familyIds, payload.address ?? "");
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-xl sm:max-w-[740px] rounded-2xl bg-white shadow-xl border border-slate-300 overflow-hidden max-h-[92vh] flex flex-col">
        {/* PC: 오버레이는 사이드바(lg:w-64)를 피해 본문 기준 가운데 정렬, 모달 폭 740px */}
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              {editingMember ? (
                <UserPen className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingMember ? "성도 정보 수정" : "새 성도 등록"}
              </h2>
              <p className="text-xs text-slate-500">
                기본 정보만 빠르게 입력하고 상세 정보는 필요 시 펼쳐 작성하세요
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

        {/* Form Body */}
        {/* 헤더 고정 · 가운데 입력 영역만 스크롤 · 하단 삭제/취소/저장 바닥 고정 */}
        <form
          onSubmit={handleSubmit}
          onKeyDown={ignoreEnterSubmit}
          className="flex-1 min-h-0 flex flex-col"
        >
          <div className="p-5 space-y-5 overflow-y-auto flex-1 min-h-0 overscroll-contain">
          {/* ===== 섹션 0: 성도 프로필 사진 업로드 ===== */}
          <div className="rounded-2xl bg-slate-50 border border-slate-300 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="relative group self-start shrink-0 rounded-2xl focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              title="클릭하여 성도 사진 업로드"
            >
              <MemberAvatar
                member={{
                  name: name.trim() || "성",
                  status,
                  photoDataUrl,
                }}
                size="lg"
              />
              <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-teal-700 text-white border-2 border-white flex items-center justify-center shadow-sm group-hover:bg-teal-800 transition-colors">
                <Camera className="w-3.5 h-3.5" />
              </span>
            </button>

            <div className="space-y-1.5 flex-1 min-w-0">
              <p className="text-sm font-bold text-slate-900">
                성도 프로필 사진
              </p>
              <p className="text-xs text-slate-500">
                클릭해 사진을 올리면 교적 표준 3:4 세로 비율로 자동 리사이즈·압축되어 저장 공간을 절약합니다.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-teal-50 border border-slate-300 hover:border-teal-400 text-xs font-bold text-slate-700 hover:text-teal-900 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-teal-700" />
                  {photoDataUrl ? "사진 변경" : "사진 등록"}
                </button>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl(undefined)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    사진 삭제
                  </button>
                )}
              </div>
              {photoError && (
                <p className="text-xs font-semibold text-rose-600">
                  {photoError}
                </p>
              )}
            </div>
          </div>

          {/* ===== 섹션 1: 기본 정보 ===== */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                기본 정보
              </h3>
              <span className="text-[13px] text-slate-400">항상 표시</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  이름 <span className="text-rose-500">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="예: 홍길동"
                    className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                  />
                  <div className="inline-flex rounded-xl border border-slate-300 overflow-hidden shrink-0">
                    {(["남", "여"] as Gender[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGender(g)}
                        className={`px-3 py-2 text-xs font-bold transition-colors ${
                          gender === g
                            ? "bg-slate-900 text-white"
                            : "bg-white text-slate-500 hover:bg-slate-50"
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  연락처
                </label>
                <PhoneInput
                  value={phone}
                  onValueChange={setPhone}
                  placeholder="숫자만 입력 (010-0000-0000)"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  직분
                </label>
                <div className="flex gap-2">
                  <select
                    aria-label="직분"
                    value={role}
                    onChange={(e) => setRole(e.target.value as MemberRole)}
                    className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                  >
                    {(() => {
                      const options = getMemberRoleOptions(settings, allMembers);
                      if (role && !options.includes(role)) options.push(role);
                      return options.map((r) => (
                        <option key={r} value={r}>
                          {r}
                          {isClergyRole(r, settings) ? ` (${PASTOR_FAMILY_LABEL})` : ""}
                        </option>
                      ));
                    })()}
                  </select>
                  {/* 은퇴: 직분은 그대로 두고 표시만 '은퇴○○', 제직회 명단에서는 빠짐 */}
                  <label
                    title={
                      retirable
                        ? `체크하면 명단에 '${retiredRoleName(role)}' 표시 · 제직회 명단에서 빠짐`
                        : "장로·권사·집사처럼 은퇴가 있는 직분에서 체크할 수 있습니다"
                    }
                    className={`inline-flex items-center gap-1.5 shrink-0 rounded-xl border px-3 text-xs font-bold ${
                      !retirable
                        ? "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                        : isRetired
                        ? "border-teal-600 bg-teal-50 text-teal-800 cursor-pointer"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={retirable && isRetired}
                      disabled={!retirable}
                      onChange={(e) => setIsRetired(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700"
                    />
                    은퇴
                  </label>
                </div>
                {retirable && isRetired && (
                  <p className="mt-1 text-[12px] text-slate-500">
                    명단에 &lsquo;{retiredRoleName(role)}&rsquo; 표시 · 제직회 명단에서 빠짐
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  등록일
                </label>
                <DateTextField
                  id="member-registered-date"
                  label="등록일"
                  value={registeredDate}
                  onChange={setRegisteredDate}
                  inputClassName="rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
              </div>

              {/* 인도자 (교적 성도 자동완성 + 자유 텍스트 입력) */}
              <div className="sm:col-span-2 relative">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  인도자{" "}
                  <span className="text-[12px] font-normal text-slate-400">
                    (성도 이름 초성/타이핑 검색 또는 &apos;직접 방문&apos;,
                    &apos;인터넷 검색&apos; 등 자유 입력)
                  </span>
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={referrer}
                      onChange={(e) => {
                        setReferrer(e.target.value);
                        setReferrerFocused(true);
                      }}
                      onFocus={() => setReferrerFocused(true)}
                      onBlur={() =>
                        setTimeout(() => setReferrerFocused(false), 150)
                      }
                      placeholder="예: 김민수, 직접 방문, 인터넷 검색, 전도지, 지인 소개"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    />

                    {referrerFocused && referrerSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-slate-300 bg-white shadow-lg overflow-hidden divide-y divide-slate-100">
                        {referrerSuggestions.map((cand) => (
                          <button
                            key={cand.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setReferrer(cand.name);
                              setReferrerFocused(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs hover:bg-teal-50 flex items-center justify-between"
                          >
                            <span className="font-bold text-slate-900">
                              {cand.name}{" "}
                              <span className="font-normal text-slate-500">
                                ({formatMemberRole(cand)})
                              </span>
                            </span>
                            <span className="text-[11px] font-semibold text-teal-700">
                              교적 성도 선택
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 자주 쓰는 자유 입력 빠른 칩 */}
                  <div className="flex flex-wrap items-center gap-1 shrink-0">
                    {["직접 방문", "인터넷 검색", "전도지", "지인 소개"].map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setReferrer(preset)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                            referrer === preset
                              ? "bg-teal-50 border-teal-400 text-teal-800"
                              : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 상세 정보 (접기/펼치기) — 인도자 바로 아래 */}
            <div className="rounded-2xl border border-slate-300 bg-slate-50/50 overflow-hidden">
              <button
                type="button"
                onClick={toggleDetails}
                aria-expanded={showDetails}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-100/70 transition-colors"
              >
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-800">상세 정보</span>
                  <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                    {detailSummary.map(({ label, filled }) => (
                      <span
                        key={label}
                        className={`whitespace-nowrap ${
                          filled ? "font-semibold text-teal-800" : "text-slate-400"
                        }`}
                      >
                        {filled || label}
                      </span>
                    ))}
                  </span>
                </div>
                {showDetails ? (
                  <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                )}
              </button>

              {showDetails && (
                <div className="p-4 pt-2 border-t border-slate-300 bg-white space-y-4">
                  {/* 생년월일(양/음력) + 세대 묶음 */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        생년월일
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        <DateTextField
                          id="member-birth-date"
                          label="생년월일"
                          lunar={birthCalendar === "음력"}
                          value={birthDate}
                          onChange={setBirthDate}
                          className="flex-1 min-w-[200px]"
                          inputClassName="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                        />
                        <div className="inline-flex rounded-xl border border-slate-300 overflow-hidden shrink-0">
                          {(["양력", "음력"] as CalendarType[]).map((cal) => (
                            <button
                              key={cal}
                              type="button"
                              onClick={() => setBirthCalendar(cal)}
                              className={`px-2.5 py-2 text-[13px] font-bold transition-colors ${
                                birthCalendar === cal
                                  ? "bg-teal-700 text-white"
                                  : "bg-white text-slate-500 hover:bg-slate-50"
                              }`}
                            >
                              {cal}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                        <span>세대 묶음</span>
                        {householdAutoFilled && (
                          <span className="text-[13px] font-medium text-emerald-600">
                            가족 세대명 자동 입력됨
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={household}
                        onChange={(e) => setHousehold(e.target.value)}
                        placeholder="비워두면 가족 연동 시 자동 입력"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                      />
                    </div>
                  </div>

                  {/* 이메일 + 주민등록번호 (기부금 영수증 전용 · 화면에는 항상 마스킹) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        이메일{" "}
                        <span className="text-[13px] text-slate-400 font-normal">
                          (기부금 영수증 발송용)
                        </span>
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="example@email.com"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        주민등록번호{" "}
                        <span className="text-[13px] text-slate-400 font-normal">
                          (영수증·홈택스용 · 뒷자리 가림)
                        </span>
                      </label>
                      {showResidentIdInput ? (
                        <div className="flex flex-wrap items-start gap-2">
                          <input
                            id="member-resident-id"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={14}
                            value={residentIdDraft}
                            onChange={(e) =>
                              setResidentIdDraft(formatResidentIdInput(e.target.value))
                            }
                            placeholder="예: 800101-1234567 (모르면 비움)"
                            className={`flex-1 min-w-[180px] rounded-xl border px-3.5 py-2 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 ${
                              residentIdDraftInvalid
                                ? "border-rose-400 focus:ring-rose-500/20"
                                : "border-slate-300 focus:ring-teal-500/20"
                            }`}
                          />
                          {storedResidentId && (
                            <button
                              type="button"
                              onClick={() => {
                                setResidentIdEditing(false);
                                setResidentIdDraft("");
                              }}
                              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"
                            >
                              변경 취소
                            </button>
                          )}
                          {residentIdDraftInvalid && (
                            <p className="w-full text-xs font-semibold text-rose-600">
                              숫자 13자리를 모두 입력해 주세요. (저장하지 않으려면 칸을
                              비워 두세요)
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-800 tabular-nums tracking-wide">
                            {maskResidentId(storedResidentId)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setResidentIdEditing(true);
                              setResidentIdDraft("");
                            }}
                            className="px-3 py-2 rounded-xl text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100"
                          >
                            다시 입력
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  "저장된 주민등록번호를 지울까요? (저장 버튼을 눌러야 반영됩니다)"
                                )
                              ) {
                                setStoredResidentId("");
                                setResidentIdDraft("");
                              }
                            }}
                            className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            지우기
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 집주소 (전체 폭) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      집주소
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="예: 서울 ○○구 ○○로 00길 00"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                    {familyLinks.length > 0 && (
                      <p className="mt-1.5 text-xs text-slate-500">
                        주소를 바꾸면 저장할 때 가족 주소도 함께 바꿀지 물어봅니다.
                      </p>
                    )}
                  </div>

                  {/* 세례 구분 + 세례 일자 */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        세례 구분
                      </label>
                      <select
                        value={baptismType}
                        onChange={(e) =>
                          setBaptismType(e.target.value as BaptismType)
                        }
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                      >
                        {BAPTISM_TYPES.map((bt) => (
                          <option key={bt} value={bt}>
                            {bt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        세례 일자{" "}
                        <span className="text-[13px] text-slate-400 font-normal">
                          (연도만 입력 가능)
                        </span>
                      </label>
                      <ClearableTextField
                        label="세례 일자"
                        value={baptismDate}
                        onChange={(next) =>
                          // 20150412 처럼 8자리를 이어서 치면 2015-04-12 로 (연도만 적는 것도 그대로 허용)
                          setBaptismDate(
                            /^\d{8}$/.test(next) ? formatDateTyping(next) : next
                          )
                        }
                        placeholder="예: 2015 또는 2015-04-12"
                        inputClassName="rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                      />
                    </div>
                  </div>

                  {/* 가족 연동 */}
                  <div className="space-y-2 pt-2 border-t border-slate-300">
                    <label className="block text-xs font-semibold text-slate-700">
                      가족 연동{" "}
                      <span className="text-[13px] font-normal text-slate-400">
                        (세대 묶음이 비어 있으면 가족 세대명이 자동 입력됩니다)
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {/* 이름·초성 자동완성 (예: `김민` 또는 `ㄱㅁㅅ`) */}
                      <div className="relative flex-1 min-w-[180px]">
                        <input
                          type="text"
                          value={familyQuery}
                          onChange={(e) => {
                            setFamilyQuery(e.target.value);
                            setNewFamilyMemberId("");
                            setFamilyIdx(0);
                            setFamilySuggestOpen(e.target.value.trim().length > 0);
                          }}
                          onFocus={() => {
                            if (familyQuery.trim() && !newFamilyMemberId) {
                              setFamilySuggestOpen(true);
                            }
                          }}
                          onBlur={() => setTimeout(() => setFamilySuggestOpen(false), 120)}
                          onKeyDown={(e) => {
                            const open = familySuggestOpen && familyMatches.length > 0;
                            if (e.key === "ArrowDown" && open) {
                              e.preventDefault();
                              setFamilyIdx((i) => (i + 1) % familyMatches.length);
                            } else if (e.key === "ArrowUp" && open) {
                              e.preventDefault();
                              setFamilyIdx(
                                (i) => (i - 1 + familyMatches.length) % familyMatches.length
                              );
                            } else if (e.key === "Escape") {
                              setFamilySuggestOpen(false);
                            } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              if (open) {
                                pickFamilyCandidate(familyMatches[familyIdx]);
                              } else if (newFamilyMemberId) {
                                handleAddFamilyLink();
                              }
                            }
                          }}
                          placeholder="가족 이름 또는 초성 검색 (예: ㄱㅁㅅ)"
                          aria-label="연동할 가족 성도 검색"
                          className={`w-full rounded-xl border px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 ${
                            newFamilyMemberId
                              ? "border-teal-500 font-bold"
                              : "border-slate-300"
                          }`}
                        />
                        {familySuggestOpen && familyQuery.trim() && (
                          <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 max-h-60 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-xl py-1">
                            {familyMatches.length === 0 ? (
                              <p className="px-3 py-2 text-xs text-slate-400">
                                일치하는 성도가 없습니다.
                              </p>
                            ) : (
                              familyMatches.map((cand, i) => (
                                <button
                                  key={cand.id}
                                  type="button"
                                  onMouseEnter={() => setFamilyIdx(i)}
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    pickFamilyCandidate(cand);
                                  }}
                                  className={`w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 ${
                                    i === familyIdx
                                      ? "bg-teal-50 text-teal-950"
                                      : "text-slate-800 hover:bg-slate-50"
                                  }`}
                                >
                                  <span className="font-bold whitespace-nowrap">
                                    {cand.status === "소천" ? `故 ${cand.name}` : cand.name}
                                  </span>
                                  <span className="text-[11px] text-slate-500 whitespace-nowrap">
                                    {formatMemberRole(cand)} · {cand.gender} · {getMemberStatusLabel(cand.status)}
                                  </span>
                                  {cand.household && (
                                    <span className="ml-auto text-[11px] text-slate-400 truncate">
                                      {cand.household}
                                    </span>
                                  )}
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                      <select
                        value={newFamilyRelation}
                        onChange={(e) =>
                          setNewFamilyRelation(e.target.value as FamilyRelation)
                        }
                        className="w-28 rounded-xl border border-slate-300 px-2.5 py-2 text-xs text-slate-800 bg-white"
                      >
                        {FAMILY_RELATIONS.map((rel) => (
                          <option key={rel} value={rel}>
                            {rel}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddFamilyLink}
                        disabled={!newFamilyMemberId}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        연결
                      </button>
                    </div>

                    {familyLinks.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {familyLinks.map((fl) => {
                          const target = allMembers.find(
                            (m) => m.id === fl.memberId
                          );
                          if (!target) return null;
                          return (
                            <span
                              key={fl.memberId}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium"
                            >
                              {target.status === "소천"
                                ? `故 ${target.name}`
                                : target.name}{" "}
                              ({fl.relation})
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveFamilyLink(fl.memberId)
                                }
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 안 다니는 가족 (미등록 · 타교회 · 비신자) — 가계도·가족 카드에 점선으로 표시 */}
                  <div className="space-y-2 pt-2 border-t border-slate-300">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        안 다니는 가족{" "}
                        <span className="text-[13px] text-slate-400 font-normal">
                          (미등록 · 타교회 · 비신자)
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setExternalDialog({ entry: null })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-stone-400 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        안 다니는 가족 추가
                      </button>
                    </div>
                    {externalFamily.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {externalFamily.map((x) => (
                          <button
                            key={x.id}
                            type="button"
                            onClick={() => setExternalDialog({ entry: x })}
                            title="클릭하여 수정 · 삭제"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-dashed border-stone-300 bg-stone-50 text-xs font-medium text-stone-700 hover:bg-stone-100 tabular-nums"
                          >
                            {externalFamilyLabel(x)}
                            <span
                              className={`text-[10px] font-bold px-1 rounded border ${FAITH_BADGE_STYLES[x.faith]}`}
                            >
                              {x.faith}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 과거 제자훈련·양육 수료 이력 */}
                  <div className="space-y-2 pt-2 border-t border-slate-300">
                    <label className="block text-xs font-semibold text-slate-700">
                      과거 제자훈련 · 양육 수료 이력 (수동 추가)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newTrainingTitle}
                        onChange={(e) => setNewTrainingTitle(e.target.value)}
                        placeholder="예: 제자훈련 1기 수료"
                        className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800"
                      />
                      <input
                        type="text"
                        value={newTrainingYear}
                        onChange={(e) => setNewTrainingYear(e.target.value)}
                        placeholder="연도"
                        className="w-20 rounded-xl border border-slate-300 px-2.5 py-2 text-xs text-slate-800 text-center"
                      />
                      <button
                        type="button"
                        onClick={handleAddTraining}
                        disabled={!newTrainingTitle.trim()}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        추가
                      </button>
                    </div>

                    {manualTrainings.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {manualTrainings.map((tr) => (
                          <li
                            key={tr.id}
                            className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs"
                          >
                            <span>
                              <strong className="text-slate-700 mr-1.5">
                                {tr.year}
                              </strong>
                              <span className="text-slate-600">{tr.title}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveTraining(tr.id)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 교적 상태 7종 (PC는 1줄) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                교적 상태
              </label>
              <div className="flex flex-wrap md:flex-nowrap gap-1.5">
                {MEMBER_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatus(st);
                      if (st === "소천" && status !== "소천" && !deceasedDate.trim()) {
                        setDeceasedDate(getTodayISO());
                      }
                    }}
                    className={`whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      status === st
                        ? st === "소천" || st === "미정착(방문종료)"
                          ? "bg-slate-700 text-white border-slate-700"
                          : st === "새가족"
                          ? "bg-teal-600 text-white border-teal-600"
                          : st === "장결자"
                          ? "bg-amber-600 text-white border-amber-600"
                          : st === "해외·기타"
                          ? "bg-sky-600 text-white border-sky-600"
                          : "bg-teal-700 text-white border-teal-700"
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {getMemberStatusLabel(st)}
                  </button>
                ))}
              </div>
            </div>

            {/* 상태별 자동 연동 안내 */}
            {status === "소천" && (
              <div className="rounded-xl bg-slate-100/90 border border-slate-300/80 p-3.5 space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  소천일 (추모일 기일 알림 기준)
                </label>
                <DateTextField
                  id="member-deceased-date"
                  label="소천일"
                  value={deceasedDate}
                  onChange={setDeceasedDate}
                  className="w-full sm:w-[17rem]"
                  inputClassName="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                />
                <p className="text-[13px] text-slate-600 leading-relaxed">
                  일반 성도 목록·재적 통계·출석부에서 자동 제외되며,{" "}
                  <strong>보관함 &gt; 소천(추모)</strong>에서 조회됩니다.
                </p>
              </div>
            )}

            {status === "새가족" && (
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-950 leading-relaxed">
                    <p className="font-bold">소속: 새가족 (출석 시 N주차 자동 집계)</p>
                    <p className="text-emerald-800 mt-0.5">
                      교육 수료 후 성도 상세 화면의{" "}
                      <strong>{tx("목장 배정 · 정착 완료")}</strong> 버튼으로 원클릭
                      정착할 수 있습니다.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-emerald-900">
                    정착 단계:
                  </span>
                  {NEWCOMER_STAGES.map((stage) => (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => setNewcomerStage(stage)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        newcomerStage === stage
                          ? stage === "진행중"
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-amber-600 text-white border-amber-600"
                          : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {stage}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {status === "장결자" && (
              <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 leading-relaxed">
                  <p className="font-bold">
                    {tx("소속 목장에 함께 표시되며, 주간 출석률 분모에서는 제외됩니다")}
                  </p>
                  <p className="text-amber-800 mt-0.5">
                    {tx("출석 체크 화면의 소속 목장 카드 맨 아래에 [장결] 표시로 나오며, 출석 복귀 시 이 목장으로 바로 연결됩니다.")}
                  </p>
                </div>
              </div>
            )}

            {status === "해외·기타" && (
              <div className="rounded-xl bg-sky-50/80 border border-sky-200 p-3.5 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <div className="text-xs text-sky-950 leading-relaxed">
                  <p className="font-bold">해외 체류 · 지방 파견 등 (연 1~2회 방문)</p>
                  <p className="text-sky-800 mt-0.5">
                    {tx("재적에는 포함되고 주일 출석률 · 연속 결석 알림 · 목장 출석부에서는 제외됩니다. 헌금 입력 · 기부금 영수증 · 목회노트는 일반 성도와 같이 기록되고, 방문하면 출석 체크 화면 맨 아래")}{" "}
                    <strong>해외·기타 방문 체크</strong>에서 체크합니다.
                  </p>
                </div>
              </div>
            )}

            {(status === "이명/휴적" || status === "미정착(방문종료)") && (
              <div className="rounded-xl bg-slate-50 border border-slate-300 p-3.5 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <p className="text-xs text-slate-600">
                  일반 명단과 출석부에서 제외되며{" "}
                  <strong>보관함 &gt; {getMemberStatusLabel(status)}</strong>에서 조회됩니다.
                </p>
              </div>
            )}

            {/* 교역자 직분: 목장 배정 대신 '목회자'로 자동 관리 */}
            {status === "출석" && isClergyRole(role, settings) && (
              <div className="rounded-xl bg-violet-50/80 border border-violet-200 p-3.5 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" />
                <div className="text-xs text-violet-950 leading-relaxed">
                  <p className="font-bold">소속: {PASTOR_FAMILY_LABEL}{tx(" (목장 배정 불필요)")}</p>
                  <p className="text-violet-800 mt-0.5">
                    {role}{tx(" 직분은 일반 목장에 들어가지 않고 출석 체크의")}{" "}
                    <strong>{PASTOR_FAMILY_LABEL}</strong> 카드에 따로 표시됩니다.
                  </p>
                </div>
              </div>
            )}

            {/* 소속 목장 (출석 · 장결자 — 새가족 전용 목장 포함) */}
            {(status === "출석" || status === "장결자") && !isClergyRole(role, settings) && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {tx("소속 목장")}{" "}
                  <span className="text-slate-400 font-normal">
                    {status === "장결자"
                      ? tx("(단일 선택 · 목장 카드 맨 아래 [장결] 표시)")
                      : newcomerTeamName
                      ? `(단일 선택 · 새가족 섬김이는 '${newcomerTeamName}' 선택)`
                      : "(단일 선택)"}
                  </span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {cellGroups.map((cg) => {
                    const selected = cellGroupId === cg.id;
                    const isNewcomerTeam = isNewcomerTeamGroup(cg);
                    return (
                      <button
                        key={cg.id}
                        type="button"
                        onClick={() => setCellGroupId(cg.id)}
                        className={`px-3 py-2 rounded-xl border text-left transition-all ${
                          selected
                            ? isNewcomerTeam
                              ? "bg-amber-50 border-amber-400 text-amber-950 ring-1 ring-amber-400/30"
                              : "bg-teal-50 border-teal-500 text-teal-900 ring-1 ring-teal-500/30"
                            : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-bold truncate">{cg.name}</p>
                          {isNewcomerTeam && (
                            <span className="text-[12px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                              섬김이
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-slate-500 truncate mt-0.5">
                          {tx("리더 ")}{cg.leaderName || "-"}
                        </p>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCellGroupId("")}
                    className={`px-3 py-2 rounded-xl border text-left transition-all ${
                      cellGroupId === ""
                        ? "bg-slate-100 border-slate-500 text-slate-900 ring-1 ring-slate-500/30"
                        : "bg-white border-dashed border-slate-300 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-xs font-bold truncate">미배정</p>
                    <p className="text-[13px] text-slate-500 truncate mt-0.5">
                      {status === "장결자" ? tx("소속 목장 없음") : "미성년 자녀 등"}
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* 사역팀 다중 체크 (새가족팀 제외된 목록) */}
            {!isArchivedStatus && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  사역팀{" "}
                  <span className="text-slate-400 font-normal">
                    (여러 개 다중 체크)
                  </span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ministryTeams.map((team) => {
                    const checked = ministryTeamIds.includes(team.id);
                    return (
                      <label
                        key={team.id}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-all select-none ${
                          checked
                            ? "bg-sky-50 border-sky-400 text-sky-900"
                            : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTeam(team.id)}
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 w-4 h-4"
                        />
                        <span className="text-xs font-semibold truncate">
                          {team.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 모바일 요람 공개 */}
          <div className="rounded-2xl border border-slate-300 bg-white px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-800">요람 공개</p>
                <p className="text-xs text-slate-500 break-keep">
                  모바일 요람에 이 성도를 보여 줄지 정합니다.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={yoram.visible}
                aria-label="요람 공개"
                onClick={() => setYoram((y) => ({ ...y, visible: !y.visible }))}
                className={`relative inline-flex items-center shrink-0 h-7 w-[52px] rounded-full transition-colors ${
                  yoram.visible ? "bg-teal-700" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    yoram.visible ? "translate-x-[27px]" : "translate-x-[4px]"
                  }`}
                />
              </button>
            </div>
            {yoram.visible && (
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-2.5 border-t border-slate-200">
                {(
                  [
                    ["photo", "사진 공개"],
                    ["phone", "전화번호 공개"],
                    ["address", "집주소 공개"],
                  ] as const
                ).map(([field, label]) => (
                  <label
                    key={field}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={yoram[field]}
                      onChange={(e) => {
                        const { checked } = e.target;
                        setYoram((y) => ({ ...y, [field]: checked }));
                      }}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-500 w-4 h-4"
                    />
                    {label}
                  </label>
                ))}
                {!yoram.phone && (
                  <p className="w-full text-xs text-slate-500 break-keep">
                    요람 명단에서 번호가 보이지 않습니다. 이 성도의 요람 본인 인증은 그대로 됩니다.
                  </p>
                )}
              </div>
            )}
            {editingMember && access.isAdmin && (
              <YoramSessionCut
                key={editingMember.id}
                memberId={editingMember.id}
                memberName={editingMember.name}
              />
            )}
          </div>
          </div>

          {/* 영구 삭제 2단계 재확인 영역 (하단 고정 바 바로 위) */}
          {editingMember && onDelete && showDeleteConfirm && (
            <div className="shrink-0 mx-5 mb-2 rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-bold text-rose-900 leading-relaxed">
                  보관함(이명/휴적 · 소천)으로 옮기지 않고 이 성도의 교적을 영구 삭제하시겠습니까? 삭제 후에는 되돌릴 수 없습니다.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(editingMember.id);
                    setShowDeleteConfirm(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-2xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  영구 삭제 확인
                </button>
              </div>
            </div>
          )}

          {saveError && (
            <p
              role="alert"
              className="shrink-0 px-5 py-2 border-t border-rose-200 bg-rose-50 text-xs font-bold text-rose-700"
            >
              {saveError}
            </p>
          )}
          <div className="shrink-0 flex items-center justify-between gap-2 px-5 py-3 border-t border-slate-300 bg-white">
            <div>
              {editingMember && onDelete && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs sm:text-sm font-bold transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  성도 삭제
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                취소
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors shadow-sm"
              >
                <Check className="w-4 h-4" />
                {editingMember ? "수정 완료" : "성도 등록"}
              </button>
            </div>
          </div>
        </form>
      </div>
      <ExternalFamilyDialog
        open={externalDialog !== null}
        initial={externalDialog?.entry ?? null}
        parentOptions={[
          ...(editingMember
            ? [{ value: `member:${editingMember.id}`, label: `${editingMember.name} (본인)` }]
            : []),
          ...familyLinks
            .filter((fl) => fl.relation === "자녀" || fl.relation === "배우자")
            .map((fl) => {
              const t = allMembers.find((m) => m.id === fl.memberId);
              return t ? { value: `member:${t.id}`, label: `${t.name} (${fl.relation})` } : null;
            })
            .filter((o): o is { value: string; label: string } => o !== null),
          ...externalFamily
            .filter((x) => x.relation === "아들" || x.relation === "딸")
            .map((x) => ({ value: `ext:${x.id}`, label: `${x.name} (${x.relation} · ${x.faith})` })),
        ]}
        onClose={() => setExternalDialog(null)}
        onSave={(entry) => {
          setExternalFamily((prev) =>
            prev.some((x) => x.id === entry.id)
              ? prev.map((x) => (x.id === entry.id ? entry : x))
              : [...prev, entry]
          );
          setExternalDialog(null);
        }}
        onDelete={(id) => {
          setExternalFamily((prev) => prev.filter((x) => x.id !== id));
          setExternalDialog(null);
        }}
      />
      <FamilyAddressDialog
        choices={addressConfirm?.choices ?? null}
        memberName={addressConfirm?.payload.name ?? ""}
        nextAddress={addressConfirm?.payload.address ?? ""}
        onClose={() => setAddressConfirm(null)}
        onConfirm={(familyIds) => {
          if (addressConfirm) finishSave(addressConfirm.payload, familyIds);
        }}
      />
    </div>
  );
}

/** 글자 입력칸 + 한 번에 비우기(×) 버튼 (값이 있을 때만 ×를 보여 줌) */
function ClearableTextField({
  value,
  onChange,
  label,
  placeholder,
  inputClassName,
}: {
  value: string;
  onChange: (next: string) => void;
  /** × 버튼 접근성 이름에 쓰는 항목명 (예: 세례 일자) */
  label: string;
  placeholder?: string;
  inputClassName: string;
}) {
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`flex-1 min-w-0 ${inputClassName}`}
      />
      {value.trim() !== "" && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={`${label} 비우기`}
          title={`${label} 비우기`}
          className="shrink-0 w-9 h-9 rounded-xl border border-slate-300 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 active:bg-rose-100 flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

