"use client";

import React, { useLayoutEffect, useRef } from "react";
import { formatKoreanPhone, nextPhoneValue, phoneDigits } from "@/lib/phone-format";

type PhoneInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> & {
  value: string;
  onValueChange: (value: string) => void;
};

/**
 * 전화번호 입력칸 — 숫자만 쳐도 한국 전화번호 형식(010-1234-5678 등)으로 하이픈 자동 삽입.
 * 커서 위치는 "커서 앞 숫자 개수"를 기준으로 복원해 중간 수정·백스페이스도 자연스럽습니다.
 */
export function PhoneInput({ value, onValueChange, ...rest }: PhoneInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const caretDigits = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const want = caretDigits.current;
    if (!el || want === null || document.activeElement !== el) return;
    caretDigits.current = null;
    let pos = 0;
    let seen = 0;
    while (pos < el.value.length && seen < want) {
      if (/\d/.test(el.value[pos])) seen += 1;
      pos += 1;
    }
    el.setSelectionRange(pos, pos);
  }, [value]);

  return (
    <input
      {...rest}
      ref={ref}
      type="tel"
      inputMode="tel"
      value={formatKoreanPhone(value) || value}
      onChange={(e) => {
        const raw = e.target.value;
        const caret = e.target.selectionStart ?? raw.length;
        const prevShown = formatKoreanPhone(value) || value;
        const next = nextPhoneValue(prevShown, raw);
        let digitsBeforeCaret = phoneDigits(raw.slice(0, caret)).length;
        // 하이픈만 지워진 경우 앞 숫자 1개가 함께 지워지므로 커서도 1칸 앞으로
        if (raw.length < prevShown.length && phoneDigits(raw) === phoneDigits(prevShown)) {
          digitsBeforeCaret = Math.max(0, digitsBeforeCaret - 1);
        }
        caretDigits.current = digitsBeforeCaret;
        onValueChange(next);
      }}
    />
  );
}
