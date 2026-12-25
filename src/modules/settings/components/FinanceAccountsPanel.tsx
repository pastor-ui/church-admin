"use client";

import React, { useMemo, useState } from "react";
import { Check, Landmark, Pencil, Plus, Repeat, Trash2, X } from "lucide-react";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import {
  formatKRW,
  getBankAccountBalances,
  isBuildingFundAccount,
  useChurchStore,
} from "@/lib/mock-store";
import { RecurringTemplateManager } from "@/modules/expenses/components/RecurringTemplateManager";
import { findOpeningAnchor } from "@/modules/finance/opening-balance";
import { WeekBasisCard } from "./WeekBasisCard";
import { YearlyOpeningBalanceCard } from "./YearlyOpeningBalanceCard";
import { kstTodayISO } from "@/lib/church-week";

/** 재정 · 예산 설정 > 주간 기준 · 고정 지출 · 통장 · 이월금 (4-2.42에서 소탭으로 분리) */
export function FinanceAccountsPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const {
    settings,
    offerings,
    expenses,
    deletedOfferings,
    deletedExpenses,
    recurringExpenseTemplates,
    addBankAccount,
    updateBankAccount,
    deleteBankAccount,
  } = useChurchStore();

  // 통장 적립금(초기잔액) 수정: 평소 읽기 전용, [수정]을 눌렀을 때만 입력칸
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accountBalanceDraft, setAccountBalanceDraft] = useState(0);
  // 주통장: 연초 확정 이월금 목록(아래 카드)과 중복되지 않게 기준만 읽기 전용으로 안내
  const primaryAccountId = (
    settings.bankAccounts.find((a) => !isBuildingFundAccount(a) && a.isDefault) ??
    settings.bankAccounts.find((a) => !isBuildingFundAccount(a))
  )?.id;
  const openingAnchor = useMemo(() => {
    return findOpeningAnchor(settings.yearlyOpeningBalances, kstTodayISO());
  }, [settings.yearlyOpeningBalances]);

  // Bank Account new form
  const [newAccName, setNewAccName] = useState("");
  const [newAccBank, setNewAccBank] = useState("");
  const [newAccInitial, setNewAccInitial] = useState(0);

  const accountBalances = useMemo(
    () =>
      getBankAccountBalances(
        settings.bankAccounts,
        offerings,
        expenses,
        settings.yearlyOpeningBalances
      ),
    [settings.bankAccounts, settings.yearlyOpeningBalances, offerings, expenses]
  );

  const hasSeparateAccount = settings.bankAccounts.some((a) => isBuildingFundAccount(a));

  /** 통장 삭제 — 주통장은 버튼 자체가 없음. 거래·고정 지출이 연결된 통장은 데이터 보호를 위해 삭제 차단 */
  const handleDeleteAccount = (account: (typeof settings.bankAccounts)[number]) => {
    if (account.id === primaryAccountId) return;
    const linked =
      offerings.filter((o) => o.accountId === account.id).length +
      expenses.filter((x) => x.accountId === account.id).length +
      deletedOfferings.filter((d) => d.record.accountId === account.id).length +
      deletedExpenses.filter((d) => d.record.accountId === account.id).length +
      recurringExpenseTemplates.filter((t) => t.accountId === account.id).length;
    if (linked > 0) {
      window.alert(
        `'${account.name}'에 연결된 수입·지출(휴지통·고정 지출 포함) ${linked}건이 있어 삭제할 수 없습니다.\n결산이 어긋나지 않도록, 해당 내역의 통장을 먼저 바꾼 뒤 삭제해 주세요.`
      );
      return;
    }
    const message = isBuildingFundAccount(account)
      ? `${account.name}을 삭제할까요? 삭제하면 반기·연간 결산서의 건축기금 적립금 표시도 함께 숨겨집니다`
      : `${account.name}을 삭제할까요?`;
    if (!window.confirm(message)) return;
    if (editingAccountId === account.id) setEditingAccountId(null);
    deleteBankAccount(account.id);
    onNotice(`${account.name}을 삭제했습니다.`);
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) return;
    addBankAccount({
      name: newAccName.trim(),
      bankName: newAccBank.trim() || undefined,
      initialBalance: newAccInitial,
    });
    setNewAccName("");
    setNewAccBank("");
    setNewAccInitial(0);
    onNotice("새 통장이 추가되었습니다.");
  };

  return (
    <div className="space-y-6">
      {/* 1. 한 주의 기준 */}
      <WeekBasisCard onNotice={onNotice} />

      {/* 2. 고정 지출 템플릿 (지출 입력 [고정 지출 불러오기] > 템플릿 관리와 같은 편집기) */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
            <Repeat className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              고정 지출 템플릿 (매주 · 매월 N주 · 분기/지정 월)
            </h2>
            <p className="text-xs text-slate-500">
              지출 입력의 <strong>[고정 지출 불러오기]</strong>가 선택 주간이 그 달 몇 번째
              주일인지 판별해 맞는 템플릿을 자동 체크합니다 · 소항목을 비우면 중분류 단독으로
              저장됩니다
            </p>
          </div>
        </div>
        <RecurringTemplateManager />
      </section>

      {/* 3. 통장(계좌) 관리 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              통장(계좌) 관리
            </h2>
            {hasSeparateAccount ? (
              <p className="text-xs text-slate-500">
                모든 헌금(건축헌금 포함)·운영 지출은 <strong>주통장</strong>으로
                합산되며, <strong>건축기금 통장</strong>은 운영 잔액과 분리해
                반기·연간 결산 시 별도 적립금으로 표시됩니다
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                모든 헌금·운영 지출은 <strong>주통장</strong>으로 합산됩니다 · 운영 잔액과
                분리할 적립 통장이 필요하면 이름에 <strong>건축기금</strong>을 넣어 아래{" "}
                <strong>통장 추가</strong>로 만들면 반기·연간 결산에 별도 적립금으로 표시됩니다
              </p>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-300 rounded-xl overflow-hidden">
          {accountBalances.map(({ account, currentBalance }) => {
            const isBuilding = isBuildingFundAccount(account);
            return (
              <div
                key={account.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 bg-white"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900">
                      {account.name}
                    </span>
                    {isBuilding ? (
                      <span className="text-[12px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                        별도 적립금 (반기·연간 결산 표기)
                      </span>
                    ) : (
                      <span className="text-[12px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                        운영 주통장 (실시간 잔액 기준)
                      </span>
                    )}
                    {account.bankName && (
                      <span className="text-[13px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                        {account.bankName}
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-sm tabular-nums font-extrabold ${
                      isBuilding ? "text-indigo-800" : "text-emerald-800"
                    }`}
                  >
                    {isBuilding ? "현재 건축기금 적립액: " : "현재 운영 잔액: "}
                    {formatKRW(currentBalance)}
                  </p>
                  {account.id === primaryAccountId && (
                    <p className="text-xs text-slate-500 tabular-nums">
                      {openingAnchor
                        ? `${openingAnchor.year}.01.01 확정 이월금 ${formatKRW(openingAnchor.amount)} 기준`
                        : `기초 잔액 ${formatKRW(account.initialBalance)} 기준`}{" "}
                      · 연초 이월금은 아래 <strong className="font-semibold text-slate-600">연초 확정 이월금</strong>에서 관리
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {account.id !== primaryAccountId &&
                    (editingAccountId === account.id ? (
                      <>
                        <span className="text-[13px] font-semibold text-slate-600 whitespace-nowrap">
                          {isBuilding ? "적립금(초기잔액):" : "초기 잔액:"}
                        </span>
                        <div className="w-44">
                          <KoreanAmountInput
                            value={accountBalanceDraft}
                            onChange={setAccountBalanceDraft}
                            compactHint
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            updateBankAccount(account.id, {
                              initialBalance: accountBalanceDraft,
                            });
                            setEditingAccountId(null);
                            onNotice(`${account.name} 적립금(초기잔액)을 저장했습니다.`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800"
                        >
                          <Check className="w-3.5 h-3.5" />
                          저장
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingAccountId(null)}
                          aria-label="수정 취소"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="text-[13px] font-semibold text-slate-600 whitespace-nowrap">
                          {isBuilding ? "적립금(초기잔액):" : "초기 잔액:"}
                        </span>
                        <span className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatKRW(account.initialBalance)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountBalanceDraft(account.initialBalance);
                            setEditingAccountId(account.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold"
                        >
                          <Pencil className="w-3 h-3" />
                          수정
                        </button>
                      </>
                    ))}
                  {/* 주통장(필수 운영 계좌)은 삭제 버튼 없음 · 건축기금 등 별도 통장은 확인 후 삭제 */}
                  {account.id !== primaryAccountId && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAccount(account)}
                      title={`${account.name} 삭제`}
                      aria-label={`${account.name} 삭제`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleAddAccount}
          className="flex flex-wrap items-start gap-2"
        >
          <input
            type="text"
            value={newAccName}
            onChange={(e) => setNewAccName(e.target.value)}
            placeholder="새 통장명 (예: 건축기금 통장)"
            className="flex-1 min-w-[160px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={newAccBank}
            onChange={(e) => setNewAccBank(e.target.value)}
            placeholder="은행명 (선택)"
            className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="w-40">
            <KoreanAmountInput
              value={newAccInitial}
              onChange={setNewAccInitial}
              placeholder="이월금 (예: 500만)"
              compactHint
            />
          </div>
          <button
            type="submit"
            disabled={!newAccName.trim()}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Plus className="w-4 h-4" />
            통장 추가
          </button>
        </form>
      </section>

      {/* 4. 연초 확정 이월금 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5">
        <YearlyOpeningBalanceCard />
      </section>
    </div>
  );
}

