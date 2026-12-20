export * from "./types";
export { OfferingInputTab } from "./components/OfferingInputTab";
export { OfferingEditModal } from "./components/OfferingEditModal";
export { OfferingTrashModal } from "./components/OfferingTrashModal";
export { ExternalDonorsTab } from "./components/ExternalDonorsTab";
export { BankCsvImportModal } from "./components/BankCsvImportModal";

export const OFFERINGS_MODULE_META = {
  id: "offerings",
  name: "헌금 관리",
  phase: 3,
  summary:
    "수입 입력([헌금 입력 | 기타 수입 입력] 분리, 2단계 초고속 Enter, ↑/↓ 자동완성), 성전/계좌 구분, 주간 전체 총 내역 실제 성도ID 동기화 인라인 수정, 주보 명단 복사, 계좌 CSV 매칭, 외부 헌금자 관리 모달",
};
