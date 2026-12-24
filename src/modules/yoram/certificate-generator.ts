/**
 * 완독 인증서 그림 생성기 (HTML5 Canvas)
 * - 바탕 그림(public/certificates)에 이름 · 교회 · 담임목사 · 직인을 얹어 A4 크기의 JPG로 만듭니다.
 * - 2100×2970은 A4 210×297mm에서 1mm가 10칸입니다. 그대로 인쇄해도 글씨와 금박이 또렷합니다.
 * - 요람 앱(church-yoram)의 src/modules/bible/certificate-generator.ts와 같은 파일입니다. 함께 고칩니다.
 */

export type CertificateScope = "ALL" | "OT" | "NT";

export interface CertificateOptions {
  scope: CertificateScope;
  planYear: number;
  memberName: string;
  memberPosition?: string;
  /** 인증서에 적을 날짜 (예: 2027년 12월 31일) */
  dateText: string;
  churchName: string;
  /** "담임목사 ○○○". 비어 있으면 교회 이름까지만 적습니다 (formatPastorLine) */
  pastorLine?: string;
  /** 교회 직인 그림. 없으면 찍지 않습니다 */
  sealUrl?: string | null;
  /** 화면에 불러 둔 고운바탕의 글꼴 이름 */
  fontFamily: string;
}

interface ScopeDesign {
  background: string;
  thumbnail: string;
  /** 리본 글씨. 앞에 연도가 붙습니다 */
  ribbon: string;
  range: string;
  /**
   * 말씀은 개역개정판과 글자가 똑같은 개역한글판 구절만 씁니다.
   * 개역개정판에만 있는 문장은 대한성서공회의 허락이 있어야 합니다.
   */
  verse: string;
  reference: string;
  ink: string;
}

const DESIGNS: Record<CertificateScope, ScopeDesign> = {
  OT: {
    background: "/certificates/ot.webp",
    thumbnail: "/certificates/small/ot.webp",
    ribbon: "구약 성경 완독",
    range: "창세기부터 말라기까지 구약 39권 929장을",
    verse: "주의 말씀은 내 발에 등이요 내 길에 빛이니이다",
    reference: "시편 119:105",
    ink: "#0b3b37",
  },
  NT: {
    background: "/certificates/nt.webp",
    thumbnail: "/certificates/small/nt.webp",
    ribbon: "신약 성경 완독",
    range: "마태복음부터 요한계시록까지 신약 27권 260장을",
    verse: "내게 능력 주시는 자 안에서 내가 모든 것을 할 수 있느니라",
    reference: "빌립보서 4:13",
    ink: "#5e1029",
  },
  ALL: {
    background: "/certificates/all.webp",
    thumbnail: "/certificates/small/all.webp",
    ribbon: "성경 전체 완독",
    range: "창세기부터 요한계시록까지 66권 1,189장을",
    verse: "눈물을 흘리며 씨를 뿌리는 자는 기쁨으로 거두리로다",
    reference: "시편 126:5",
    ink: "#17245f",
  },
};

const W = 2100;
const H = 2970;
const CENTER = W / 2;
const BODY_INK = "#3d3a36";
const SEAL_SIZE = 220;

export function certificateThumbnail(scope: CertificateScope): string {
  return DESIGNS[scope].thumbnail;
}

/**
 * 교회 설정의 대표자명 · 직함을 "담임목사 ○○○"로 바꿉니다.
 * 새로 설치한 교회의 기본값("담임목사")처럼 이름이 없으면 빈 글자를 돌려줍니다.
 */
export function formatPastorLine(name?: string, title?: string): string {
  const personName = (name ?? "").trim().replace(/\s*(담임)?목사님?$/, "");
  if (!personName) return "";
  const role = (title ?? "").trim();
  return `${!role || role === "목사" ? "담임목사" : role} ${personName}`;
}

interface TextStyle {
  size: number;
  color: string;
  /** 글자 사이 */
  spacing?: number;
  /** 이 너비를 넘으면 글씨를 줄여 한 줄에 맞춥니다 */
  maxWidth?: number;
}

/** 가운데 맞춘 한 줄. 줄 너비를 돌려줍니다. (사파리는 캔버스 letterSpacing을 몰라 한 글자씩 그립니다) */
function drawCentered(
  ctx: CanvasRenderingContext2D,
  fontFamily: string,
  text: string,
  baseline: number,
  { size, color, spacing = 0, maxWidth = 1400 }: TextStyle,
  /** 글자가 놓일 x에 따라 위아래로 옮기고 기울입니다 (리본의 휜 정도) */
  bend?: (x: number) => { dy: number; angle: number }
): number {
  const chars = [...text];
  const measure = (px: number) => {
    ctx.font = `700 ${px}px ${fontFamily}`;
    const gap = (spacing * px) / size;
    const widths = chars.map((ch) => ctx.measureText(ch).width + gap);
    return { widths, gap, total: widths.reduce((a, b) => a + b, 0) - gap };
  };

  let line = measure(size);
  if (line.total > maxWidth) {
    line = measure(Math.floor((size * maxWidth) / line.total));
  }

  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  let x = CENTER - line.total / 2;
  chars.forEach((ch, i) => {
    const middle = x + (line.widths[i] - line.gap) / 2;
    const { dy, angle } = bend?.(middle) ?? { dy: 0, angle: 0 };
    ctx.save();
    ctx.translate(middle, baseline + dy);
    ctx.rotate(angle);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    x += line.widths[i];
  });
  return line.total;
}

/** 바탕 그림의 리본은 640~1460 사이에서 가운데가 19만큼 솟아 있습니다 */
function ribbonBend(x: number) {
  const t = Math.min(1, Math.max(0, (x - 640) / 820));
  return { dy: -76 * t * (1 - t), angle: Math.atan((-76 * (1 - 2 * t)) / 820) };
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** 등록된 직인을 인주처럼 종이 위에 겹쳐 찍습니다. 흰 바탕의 사진이어도 바탕은 비칩니다. */
async function stampSeal(
  ctx: CanvasRenderingContext2D,
  sealUrl: string,
  centerX: number,
  centerY: number
) {
  let seal: HTMLImageElement;
  try {
    seal = await loadImage(sealUrl);
  } catch {
    // 직인 그림이 깨졌으면 직인 없이 마칩니다
    return;
  }
  const scale =
    SEAL_SIZE / Math.max(seal.naturalWidth || 1, seal.naturalHeight || 1);
  const w = seal.naturalWidth * scale;
  const h = seal.naturalHeight * scale;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.92;
  ctx.drawImage(seal, centerX - w / 2, centerY - h / 2, w, h);
  ctx.restore();
}

export async function generateBibleCertificate(
  opts: CertificateOptions
): Promise<Blob> {
  const design = DESIGNS[opts.scope];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("인증서 캔버스를 초기화하지 못했습니다.");

  const ribbon = `${opts.planYear} ${design.ribbon}`;
  const nameLine = `${opts.memberName} ${opts.memberPosition || "성도"}`;
  const pastorLine = opts.pastorLine ?? "";
  const body = [
    "위 성도님은 하나님의 말씀을 사모하여",
    design.range,
    "한 장 한 장 끝까지 읽으셨습니다.",
    "말씀과 함께 걸어오신 귀한 걸음을",
    "온 교회가 함께 기뻐하며 이 증서를 드립니다.",
  ];
  const verse = `“${design.verse}”`;

  const allText = [
    ribbon,
    nameLine,
    ...body,
    verse,
    design.reference,
    opts.dateText,
    opts.churchName,
    pastorLine,
  ].join("");
  // 한글 글꼴은 글자 묶음별로 나뉘어 있어, 여기 쓰는 글자가 든 묶음을 먼저 받습니다.
  // 받지 못하면 휴대폰의 기본 글꼴로 그립니다.
  const [background] = await Promise.all([
    loadImage(design.background),
    document.fonts
      .load(`700 100px ${opts.fontFamily}`, allText)
      .catch(() => undefined),
  ]);
  ctx.drawImage(background, 0, 0, W, H);

  const line = (text: string, baseline: number, style: TextStyle) =>
    drawCentered(ctx, opts.fontFamily, text, baseline, style);

  drawCentered(
    ctx,
    opts.fontFamily,
    ribbon,
    1053,
    { size: 60, color: "#fff6d8", spacing: 4, maxWidth: 740 },
    ribbonBend
  );
  line(nameLine, 1556, {
    size: 136,
    color: design.ink,
    spacing: 12,
    maxWidth: 1260,
  });

  body.forEach((text, i) => {
    const isRange = i === 1;
    line(text, 1734 + i * 84, {
      size: isRange ? 58 : 54,
      color: isRange ? design.ink : BODY_INK,
    });
  });
  line(verse, 2174, { size: 42, color: "#7d5f22" });
  line(design.reference, 2228, { size: 34, color: "#8f7440" });

  // 목사님 이름이 없으면 날짜와 교회 이름을 조금 내려 빈자리를 메웁니다
  const footerShift = pastorLine ? 0 : 44;
  line(opts.dateText, 2350 + footerShift, { size: 50, color: BODY_INK });
  // 왼쪽 메달에 닿지 않는 너비
  const churchWidth = line(opts.churchName, 2470 + footerShift, {
    size: 92,
    color: design.ink,
    spacing: 8,
    maxWidth: 700,
  });
  const pastorWidth = pastorLine
    ? line(pastorLine, 2574, {
        size: 60,
        color: "#2d2a27",
        spacing: 4,
        maxWidth: 640,
      })
    : 0;

  if (opts.sealUrl) {
    // 맨 아랫줄 끝 글자에 살짝 걸치게
    const signedWidth = pastorLine ? pastorWidth : churchWidth;
    await stampSeal(
      ctx,
      opts.sealUrl,
      CENTER + signedWidth / 2 + SEAL_SIZE * 0.42,
      pastorLine ? 2540 : 2484
    );
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("인증서 그림을 만들지 못했습니다."));
      },
      "image/jpeg",
      0.93
    );
  });
}

export function downloadBlobAsFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
