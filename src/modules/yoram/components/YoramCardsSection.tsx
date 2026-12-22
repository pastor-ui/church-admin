"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  LayoutGrid,
  Link2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  BUILTIN_YORAM_CARD_KEYS,
  YORAM_SECTION_LABELS,
  YORAM_VISIBILITY_LABELS,
  type YoramCard,
  type YoramCardSection,
  type YoramCardVisibility,
} from "../types";

interface YoramCardsSectionProps {
  cards: YoramCard[];
  disabled?: boolean;
  onUpdateCard: (card: YoramCard) => Promise<void>;
  onCreateCard: (input: {
    title: string;
    subtitle: string;
    icon: string;
    section: YoramCardSection;
    visibility: YoramCardVisibility;
    link_url: string;
    enabled: boolean;
    sort_order: number;
  }) => Promise<void>;
  onDeleteCard: (id: string) => Promise<void>;
  onReorderCards: (nextOrder: YoramCard[]) => Promise<void>;
}

const SECTION_OPTIONS: YoramCardSection[] = [
  "hero",
  "primary",
  "media",
  "secondary",
  "footer",
];
const VISIBILITY_OPTIONS: YoramCardVisibility[] = ["public", "member", "leader"];

export function YoramCardsSection({
  cards,
  disabled,
  onUpdateCard,
  onCreateCard,
  onDeleteCard,
  onReorderCards,
}: YoramCardsSectionProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<YoramCard | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [newSection, setNewSection] = useState<YoramCardSection>("footer");
  const [newVisibility, setNewVisibility] = useState<YoramCardVisibility>("public");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const sortedCards = [...cards].sort((a, b) => a.sort_order - b.sort_order);

  const handleToggleEnabled = async (card: YoramCard) => {
    if (disabled || busyId) return;
    setBusyId(card.id);
    setErrMsg(null);
    try {
      await onUpdateCard({ ...card, enabled: !card.enabled });
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "카드 상태를 변경하지 못했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    if (disabled || busyId) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= sortedCards.length) return;
    const next = [...sortedCards];
    const [item] = next.splice(index, 1);
    next.splice(targetIdx, 0, item);
    setBusyId(item.id);
    setErrMsg(null);
    try {
      await onReorderCards(next);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "순서를 변경하지 못했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async () => {
    if (!editDraft || disabled) return;
    if (!editDraft.title.trim()) {
      setErrMsg("카드 제목을 입력해 주세요.");
      return;
    }
    setBusyId(editDraft.id);
    setErrMsg(null);
    try {
      await onUpdateCard(editDraft);
      setEditingId(null);
      setEditDraft(null);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "카드 저장에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (card: YoramCard) => {
    if (disabled || BUILTIN_YORAM_CARD_KEYS.has(card.card_key)) return;
    if (!window.confirm(`"${card.title}" 커스텀 카드를 삭제할까요?`)) return;
    setBusyId(card.id);
    setErrMsg(null);
    try {
      await onDeleteCard(card.id);
      if (editingId === card.id) {
        setEditingId(null);
        setEditDraft(null);
      }
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "카드 삭제에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    if (!newTitle.trim()) {
      setErrMsg("새 카드 제목을 입력해 주세요.");
      return;
    }
    setBusyId("new");
    setErrMsg(null);
    try {
      const maxOrder = sortedCards.reduce((m, c) => Math.max(m, c.sort_order), 0);
      await onCreateCard({
        title: newTitle.trim(),
        subtitle: newSubtitle.trim(),
        icon: "link",
        section: newSection,
        visibility: newVisibility,
        link_url: newLinkUrl.trim(),
        enabled: true,
        sort_order: maxOrder + 10,
      });
      setNewTitle("");
      setNewSubtitle("");
      setNewLinkUrl("");
      setAdding(false);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "카드를 추가하지 못했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <LayoutGrid className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              2. 메인 카드박스 관리
            </h3>
            <p className="text-xs text-slate-500 break-keep">
              요람 앱 첫 화면에 보일 카드를 켜고 끄거나 제목·순서를 바꾸고, 외부 링크 카드를 추가합니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setAdding((v) => !v);
            setErrMsg(null);
          }}
          className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          새 링크 카드 추가
        </button>
      </div>

      {errMsg && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
          {errMsg}
        </p>
      )}

      {adding && (
        <form
          onSubmit={handleAddCustom}
          className="rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 space-y-3"
        >
          <p className="text-xs font-bold text-teal-900">새 외부 링크 카드 추가</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="카드 제목 (예: 교회 소식지, 차량 운행표)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
            <input
              type="text"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder="짧은 부제 (예: 이번 주 안내 확인)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
            <input
              type="url"
              value={newLinkUrl}
              onChange={(e) => setNewLinkUrl(e.target.value)}
              placeholder="연결할 웹 주소 (https://...)"
              className="sm:col-span-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
            <select
              value={newSection}
              onChange={(e) => setNewSection(e.target.value as YoramCardSection)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            >
              {SECTION_OPTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  영역: {YORAM_SECTION_LABELS[sec]}
                </option>
              ))}
            </select>
            <select
              value={newVisibility}
              onChange={(e) =>
                setNewVisibility(e.target.value as YoramCardVisibility)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            >
              {VISIBILITY_OPTIONS.map((vis) => (
                <option key={vis} value={vis}>
                  대상: {YORAM_VISIBILITY_LABELS[vis]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={busyId === "new"}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-xs font-bold text-white disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              카드 추가
            </button>
          </div>
        </form>
      )}

      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
        {sortedCards.map((card, idx) => {
          const isEditing = editingId === card.id && editDraft !== null;
          const isBuiltin = BUILTIN_YORAM_CARD_KEYS.has(card.card_key);
          const isBusy = busyId === card.id;

          if (isEditing) {
            return (
              <li key={card.id} className="bg-slate-50/80 p-3.5 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      카드 제목
                    </label>
                    <input
                      type="text"
                      value={editDraft.title}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, title: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      부제 (짧은 설명)
                    </label>
                    <input
                      type="text"
                      value={editDraft.subtitle}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, subtitle: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  {!isBuiltin && (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        연결 URL
                      </label>
                      <input
                        type="url"
                        value={editDraft.link_url}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, link_url: e.target.value })
                        }
                        placeholder="https://..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    {!isBuiltin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(card)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        삭제
                      </button>
                    )}
                    <span className="text-[11px] text-slate-400">
                      {YORAM_SECTION_LABELS[card.section]} ·{" "}
                      {YORAM_VISIBILITY_LABELS[card.visibility]}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditDraft(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                      취소
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSaveEdit()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-xs font-bold text-white disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      저장
                    </button>
                  </div>
                </div>
              </li>
            );
          }

          return (
            <li
              key={card.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                card.enabled ? "bg-white" : "bg-slate-50/70"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={card.enabled}
                  aria-label={`${card.title} 표시 여부`}
                  disabled={disabled || isBusy}
                  onClick={() => void handleToggleEnabled(card)}
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                    card.enabled ? "bg-teal-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      card.enabled ? "translate-x-5" : "translate-x-1"
                    }`}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-sm font-bold break-keep ${
                        card.enabled ? "text-slate-900" : "text-slate-400 line-through"
                      }`}
                    >
                      {card.title}
                    </span>
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 whitespace-nowrap">
                      {YORAM_SECTION_LABELS[card.section]}
                    </span>
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 whitespace-nowrap">
                      {YORAM_VISIBILITY_LABELS[card.visibility]}
                    </span>
                    {!isBuiltin && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-teal-50 text-teal-700 whitespace-nowrap">
                        <Link2 className="w-3 h-3" />
                        링크
                      </span>
                    )}
                  </div>
                  {card.subtitle && (
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {card.subtitle}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  disabled={disabled || isBusy || idx === 0}
                  onClick={() => void handleMove(idx, -1)}
                  aria-label={`${card.title} 위로 이동`}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled || isBusy || idx === sortedCards.length - 1}
                  onClick={() => void handleMove(idx, 1)}
                  aria-label={`${card.title} 아래로 이동`}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled || isBusy}
                  onClick={() => {
                    setEditingId(card.id);
                    setEditDraft({ ...card });
                    setErrMsg(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap disabled:opacity-50"
                >
                  <Pencil className="w-3 h-3" />
                  수정
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
