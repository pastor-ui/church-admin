/**
 * 성도 프로필 사진 자동 3:4 세로 비율 크롭 · 리사이즈 · JPEG 압축 유틸리티
 * (교적 표준 3:4 비율 240x320px, 약 12~28KB 수준으로 압축해 localStorage 용량 절약)
 */
export function resizeMemberPhotoToDataUrl(
  file: File,
  targetWidth = 240,
  targetHeight = 320,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("이미지 파일(JPG, PNG, WebP 등)만 업로드할 수 있습니다."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("이미지 파일을 읽지 못했습니다."));
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) {
        reject(new Error("이미지 데이터가 비어 있습니다."));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error("이미지를 불러올 수 없습니다."));
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(dataUrl);
            return;
          }

          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(0, 0, targetWidth, targetHeight);

          // 3:4 세로 비율 중앙-상단 크롭
          const targetRatio = targetWidth / targetHeight; // 0.75
          const srcRatio = img.width / img.height;
          let sw = img.width;
          let sh = img.height;
          let sx = 0;
          let sy = 0;

          if (srcRatio > targetRatio) {
            sw = Math.floor(img.height * targetRatio);
            sx = Math.floor((img.width - sw) / 2);
          } else {
            sh = Math.floor(img.width / targetRatio);
            sy = Math.floor((img.height - sh) * 0.2);
          }

          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);

          const compressed = canvas.toDataURL("image/jpeg", quality);
          resolve(compressed);
        } catch (err) {
          reject(err);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
