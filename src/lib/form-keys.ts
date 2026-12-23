import type React from "react";

/**
 * 입력칸에서 엔터를 눌러도 저장되며 창이 닫히지 않게 함 (form 의 onKeyDown 에 연결)
 *  - 저장은 저장 버튼을 직접 눌렀을 때만 합니다.
 */
export function ignoreEnterSubmit(e: React.KeyboardEvent<HTMLFormElement>) {
  if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
    e.preventDefault();
  }
}
