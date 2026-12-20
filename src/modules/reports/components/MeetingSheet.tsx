"use client";

import React, { useRef, useState } from "react";
import {
  SHEET_MM,
  estimateTextMm,
  fitScale,
  formatSheetAmount,
  type ExpenseLine,
  type MeetingSheetData,
  type MeetingSheetLayout,
  type NoteLine,
  type SheetRow,
  type Triple,
} from "../meeting-sheet";

interface MeetingSheetProps {
  data: MeetingSheetData;
  title: string;
  /** 제목 저장 (빈 값 = 기본 제목으로) — 없으면 보기 전용 */
  onTitleSave?: (title: string) => void;
  layout: MeetingSheetLayout;
  churchName: string;
  reporter: string;
  noteTitle: string;
  notes: NoteLine[];
  /** 건축기금 적립금 (null = 칸 숨김) */
  buildingFund: number | null;
}

/** 문서 제목 — 클릭하면 그 자리에서 수정 (Enter·바깥 클릭 저장, Esc 취소, 비우면 기본 제목) */
function SheetTitle({
  title,
  widthMm,
  onSave,
}: {
  title: string;
  widthMm: number;
  onSave?: (title: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const fontSize = `${19 * fitScale(draft ?? title, 19, widthMm, true, 0.5)}pt`;
  if (draft !== null && onSave) {
    return (
      <h1 style={{ fontSize }}>
        <input
          value={draft}
          autoFocus
          maxLength={60}
          aria-label="문서 제목"
          placeholder="비우면 기본 제목"
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 무시
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
          onBlur={() => {
            if (!cancelled.current) onSave(draft.trim().replace(/\s+/g, " "));
            cancelled.current = false;
            setDraft(null);
          }}
          style={{ width: `${widthMm}mm` }}
        />
      </h1>
    );
  }
  if (!onSave) return <h1 style={{ fontSize }}>{title}</h1>;
  return (
    <h1 style={{ fontSize }}>
      <button type="button" onClick={() => setDraft(title)} title="클릭해서 제목 수정">
        {title}
        <span className="no-print ms-edit" aria-hidden>
          ✎
        </span>
      </button>
    </h1>
  );
}

function Amounts({ values }: { values: Triple }) {
  return (
    <>
      {values.map((v, i) => (
        <td key={i} className={`n c${i}${v === 0 ? " z" : ""}`}>
          {formatSheetAmount(v)}
        </td>
      ))}
    </>
  );
}

/**
 * 회의용 A4 가로 1장 표 (예산안 · 전반기 결산 공용, 그리기 전용)
 *  - 모든 치수는 mm/pt 고정이라 화면 미리보기와 인쇄 결과가 같습니다. 스타일은 globals.css `.meeting-sheet`
 */
export function MeetingSheet({
  data,
  title,
  onTitleSave,
  layout,
  churchName,
  reporter,
  noteTitle,
  notes,
  buildingFund,
}: MeetingSheetProps) {
  const fs = layout.fontScale;
  const nameCell = (name: string, widthMm: number) => (
    <td className="l" style={{ fontSize: `${9 * fs * fitScale(name, 9 * fs, widthMm)}pt` }}>
      {name}
    </td>
  );
  const heads = data.columns.map((c, i) => (
    <th key={c.label} className={`c${i}`}>
      {c.label}
      {c.sub && <small>{c.sub}</small>}
    </th>
  ));
  const tableHead = (title: React.ReactNode) => (
    <thead>
      <tr className="bar">
        <th colSpan={4}>{title}</th>
      </tr>
      <tr className="cols">
        <th className="l">항목</th>
        {heads}
      </tr>
    </thead>
  );
  const cols = (nameMm: number, totalMm: number) => (
    <colgroup>
      <col style={{ width: `${nameMm}mm` }} />
      {[0, 1, 2].map((i) => (
        <col key={i} style={{ width: `${(totalMm - nameMm) / 3}mm` }} />
      ))}
    </colgroup>
  );
  const itemRow = (row: SheetRow, widthMm: number) => (
    <tr key={row.key} className={row.breakAfter ? "brk" : undefined}>
      {nameCell(row.name, widthMm)}
      <Amounts values={row.values} />
    </tr>
  );
  const expenseLine = (line: ExpenseLine) => {
    if (line.type === "row") return itemRow(line.row, SHEET_MM.expenseName - 3);
    const { group, continued } = line;
    const tag = continued ? "계속" : group.tag;
    const width = SHEET_MM.expenseName - (tag ? 9 : 2.5);
    return (
      <tr key={line.key} className="gh">
        <td
          className="l"
          style={{ fontSize: `${9.6 * fs * fitScale(group.name, 9.6 * fs, width, true)}pt` }}
        >
          {group.name}
          {tag && <i>{tag}</i>}
        </td>
        {continued ? (
          [0, 1, 2].map((i) => <td key={i} className={`c${i}`} />)
        ) : (
          <Amounts values={group.sum} />
        )}
      </tr>
    );
  };
  const totalRow = (label: string, values: Triple, heightMm: number) => (
    <tr className="tot" style={{ height: `${heightMm}mm` }}>
      <td className="l">{label}</td>
      <Amounts values={values} />
    </tr>
  );

  const style = {
    width: `${SHEET_MM.width}mm`,
    height: `${SHEET_MM.height}mm`,
    "--ms-row": `${layout.rowMm}mm`,
    "--ms-body": `${layout.bodyMm + SHEET_MM.bar + SHEET_MM.cols}mm`,
    "--ms-name": `${9 * fs}pt`,
    "--ms-num": `${9 * fs * layout.numberScale}pt`,
    "--ms-sum": `${9.4 * Math.min(1, layout.numberScale / 0.85)}pt`,
    "--ms-tot": `${9.4 * Math.min(1, fs) * layout.numberScale}pt`,
    "--ms-note": `${layout.noteScale}`,
  } as React.CSSProperties;

  const { balance } = data;
  // 제목은 가운데 정렬 — 오른쪽 교회명·보고자와 겹치지 않는 폭까지만 쓰고 넘으면 글자를 줄임
  const sideMm = Math.max(
    estimateTextMm(churchName, 8.5),
    reporter ? estimateTextMm(`보고자 : ${reporter}`, 9.5, true) : 0
  );
  const titleMm = SHEET_MM.width - 2 * (sideMm + 5);
  return (
    <div className="meeting-sheet" style={style}>
      <header>
        <SheetTitle title={title} widthMm={titleMm} onSave={onTitleSave} />
        <p>
          <span>{churchName}</span>
          {reporter && <b>보고자 : {reporter}</b>}
        </p>
      </header>

      <div className="ms-main">
        <div style={{ width: `${SHEET_MM.incomeWidth}mm` }}>
          <table>
            {cols(SHEET_MM.incomeName, SHEET_MM.incomeWidth)}
            {tableHead("수입부")}
            <tbody className="income">
              {data.income.rows.map((r) => itemRow(r, SHEET_MM.incomeName - 2.4))}
              {totalRow("수입계", data.income.total, layout.incomeTotalMm)}
            </tbody>
          </table>
          {notes.length > 0 && (
            <div className="ms-note" style={{ maxHeight: `${layout.notesMm}mm` }}>
              <b>※ {noteTitle}</b>
              {notes.map((n, i) => (
                <p key={i}>
                  {n.label && <strong>{n.label}</strong>}
                  <span>{n.text}</span>
                </p>
              ))}
            </div>
          )}
        </div>
        <table style={{ width: `${SHEET_MM.expenseWidth}mm` }}>
          {cols(SHEET_MM.expenseName, SHEET_MM.expenseWidth)}
          {tableHead(
            <>
              지출부 <small>1</small>
            </>
          )}
          <tbody>{layout.left.map(expenseLine)}</tbody>
        </table>
        <table style={{ width: `${SHEET_MM.expenseWidth}mm` }}>
          {cols(SHEET_MM.expenseName, SHEET_MM.expenseWidth)}
          {tableHead(
            <>
              지출부 <small>2</small>
            </>
          )}
          <tbody>
            {layout.right.map(expenseLine)}
            {totalRow("지출계", data.expense.total, layout.expenseTotalMm)}
          </tbody>
        </table>
      </div>

      <footer>
        <table className="ms-sum">
          {cols(24, 97.5)}
          <tbody>
            <tr className="cols">
              <th className="l">총괄</th>
              {heads}
            </tr>
            <tr>
              <td className="l">총수입</td>
              <Amounts values={data.income.total} />
            </tr>
            <tr>
              <td className="l">총지출</td>
              <Amounts values={data.expense.total} />
            </tr>
            <tr className="last">
              <td className="l">수입 − 지출</td>
              <Amounts values={data.net} />
            </tr>
          </tbody>
        </table>
        <div className="ms-bal">
          <h3>
            총잔액 <small>{balance.label}{balance.note ? ` · ${balance.note}` : ""}</small>
          </h3>
          <div className="eq">
            <div>
              <span>이월금</span>
              <b>{formatSheetAmount(balance.opening)}</b>
            </div>
            <u>+</u>
            <div>
              <span>총수입</span>
              <b>{formatSheetAmount(balance.income)}</b>
            </div>
            <u>−</u>
            <div>
              <span>총지출</span>
              <b>{formatSheetAmount(balance.expense)}</b>
            </div>
            <u>=</u>
            <div className="fin">
              <span>최종잔액</span>
              <b>{formatSheetAmount(balance.closing)}</b>
            </div>
          </div>
        </div>
        {buildingFund !== null && (
          <div className="ms-bal ms-fund">
            <h3>건축기금 적립금</h3>
            <div className="eq">
              <div>
                <b>{formatSheetAmount(buildingFund)}</b>
              </div>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
