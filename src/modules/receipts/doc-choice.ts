/**
 * 영수증 창에서 뺀 증빙 서류를 이 컴퓨터(브라우저)에 기억해, 다음에 여는 영수증도 같은 선택으로 시작
 *  - 체크한 것이 아니라 뺀 것을 기억하므로, 새로 등록한 서류는 처음부터 체크되어 나옵니다.
 */
const KEY = "church-admin-receipt-docs-unchecked";

export function loadUncheckedDocIds(): string[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function rememberDocChoice(docId: string, checked: boolean) {
  const rest = loadUncheckedDocIds().filter((id) => id !== docId);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(checked ? rest : [...rest, docId]));
  } catch {
    // 저장 공간을 쓸 수 없는 브라우저에서는 기억하지 않음
  }
}
