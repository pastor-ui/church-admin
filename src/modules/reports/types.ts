export type ReportPeriodKind =
  | "Q1"
  | "Q2"
  | "Q3"
  | "Q4"
  | "H1"
  | "H2"
  | "ANNUAL";

export interface ReportPeriodOption {
  id: ReportPeriodKind;
  label: string;
  shortLabel: string;
  startMonth: number; // 1~12
  endMonth: number; // 1~12
}

export const REPORT_PERIOD_OPTIONS: ReportPeriodOption[] = [
  { id: "Q1", label: "1분기 (1~3월)", shortLabel: "1분기", startMonth: 1, endMonth: 3 },
  { id: "Q2", label: "2분기 (4~6월)", shortLabel: "2분기", startMonth: 4, endMonth: 6 },
  { id: "Q3", label: "3분기 (7~9월)", shortLabel: "3분기", startMonth: 7, endMonth: 9 },
  { id: "Q4", label: "4분기 (10~12월)", shortLabel: "4분기", startMonth: 10, endMonth: 12 },
  { id: "H1", label: "상반기 (1~6월)", shortLabel: "상반기", startMonth: 1, endMonth: 6 },
  { id: "H2", label: "하반기 (7~12월)", shortLabel: "하반기", startMonth: 7, endMonth: 12 },
  { id: "ANNUAL", label: "연간 결산 (공동의회용)", shortLabel: "연간 결산", startMonth: 1, endMonth: 12 },
];

export interface FinanceSummaryReport {
  period: string;
  totalOfferings: number;
  totalExpenses: number;
  balance: number;
}
