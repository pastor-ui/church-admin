/**
 * PDF로 저장할 때의 기본 파일 이름 `일련번호-기존 이름-발급 이름` (예: `2027-0001-홍길동-홍영희`)
 *  - 기존 이름: 교적·외부 주소록(헌금 기록)의 이름, 발급 이름: 영수증에 찍힌 이름
 *  - 두 이름이 같거나 기존 이름이 없으면 한 번만 적음 (예: `2027-0001-홍길동`)
 */
export function receiptFileTitle(
  serialNumber: string,
  originalName: string | undefined,
  issuedName: string
): string {
  const issued = cleanFilePart(issuedName);
  const original = cleanFilePart(originalName ?? "");
  return [cleanFilePart(serialNumber), original === issued ? "" : original, issued]
    .filter(Boolean)
    .join("-");
}

function cleanFilePart(text: string): string {
  return text
    // 파일 이름에 쓸 수 없는 글자는 빈칸으로
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/, "");
}

let restoreTitle: (() => void) | null = null;

/** 브라우저는 문서 제목을 PDF 파일 이름으로 쓰므로, 인쇄하는 동안만 제목을 바꿈 */
export function printWithFileName(title: string) {
  restoreTitle?.();
  const prev = document.title;
  let timer: ReturnType<typeof setTimeout>;
  const restore = () => {
    clearTimeout(timer);
    window.removeEventListener("afterprint", later);
    if (document.title === title) document.title = prev;
    if (restoreTitle === restore) restoreTitle = null;
  };
  // 휴대폰은 미리보기를 그리는 중에 afterprint 가 먼저 오기도 해서 잠시 뒤에 되돌림
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(restore, 800);
  };
  // afterprint 가 오지 않는 브라우저 대비
  timer = setTimeout(restore, 60_000);
  window.addEventListener("afterprint", later);
  restoreTitle = restore;
  document.title = title;
  window.print();
}
