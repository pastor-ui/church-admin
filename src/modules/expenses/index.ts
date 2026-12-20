export * from "./types";
export * from "./memo";
export { ExpenseRecordTab } from "./components/ExpenseRecordTab";
export { ExpenseEditModal } from "./components/ExpenseEditModal";
export { ExpenseTrashModal } from "./components/ExpenseTrashModal";
export { PastorStipendTab } from "./components/PastorStipendTab";
export { RecurringTemplatesModal } from "./components/RecurringTemplatesModal";

export const EXPENSES_MODULE_META = {
  id: "expenses",
  name: "지출 기록",
  phase: 3,
  summary:
    "주 단위 목록형 연속 Enter 시트, 2단계 대분류→중분류 선택 + 키워드·이력 자동 분류, 고정 지출 템플릿, 수정 모달/영수증 첨부/안전 삭제 휴지통",
};
