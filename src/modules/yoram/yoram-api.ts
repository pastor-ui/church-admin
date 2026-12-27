import { getSupabaseClient, type DataMode } from "@/lib/supabase/client";
import {
  compressTemplateImage,
  processBulletinFiles,
} from "./bulletin-upload";
import {
  DEFAULT_YORAM_CARDS,
  DEFAULT_YORAM_SETTINGS,
  LEGACY_BIBLE_AUDIO_URL,
  normalizeTemplateOverlay,
  parseBulletinSplitConfig,
  serializeBulletinSplitConfig,
  type YoramBibleFinisher,
  type YoramBibleProgress,
  type YoramBulletin,
  type YoramBulletinCoverSheet,
  type YoramBulletinSplitMode,
  type YoramCard,
  type YoramMemberSession,
  type YoramPrayerRequest,
  type YoramProfileRequest,
  type YoramProfileRequestStatus,
  type YoramSettings,
  type YoramYoutubeChannel,
} from "./types";

const LOCAL_YORAM_STORAGE_KEY = "church-admin-yoram-demo-v1";

/** 알림 배지·홈·리더 화면 간 즉시 동기화를 위한 커스텀 이벤트 */
export const YORAM_DATA_CHANGED_EVENT = "church-admin:yoram-changed";

export function emitYoramDataChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(YORAM_DATA_CHANGED_EVENT));
  }
}

interface LocalYoramState {
  settings: YoramSettings;
  cards: YoramCard[];
  bulletins: YoramBulletin[];
  prayers: YoramPrayerRequest[];
  profileRequests: YoramProfileRequest[];
  churchPassword?: string;
}

/** 로컬 체험 모드 전용 샘플 (가상 교적 m-01·m-03 연동 · 실제 교회/성도 정보 없음) */
function createDemoLocalState(): LocalYoramState {
  const now = Date.now();
  return {
    settings: { ...DEFAULT_YORAM_SETTINGS },
    cards: DEFAULT_YORAM_CARDS.map((c) => ({ ...c })),
    bulletins: [],
    prayers: [
      {
        id: "demo-prayer-1",
        member_id: "m-01",
        member_name: "김민수",
        group_id: "cg-1",
        target: "pastor_and_leader",
        content: "이번 주 가족 건강과 직장 일정을 위해 함께 기도 부탁드립니다. (체험 모드 예시)",
        is_read_by_pastor: false,
        is_read_by_leader: false,
        created_at: new Date(now - 1000 * 60 * 45).toISOString(),
      },
      {
        id: "demo-prayer-2",
        member_id: "m-02",
        member_name: "이은정",
        group_id: "cg-1",
        target: "pastor_only",
        content: "가정의 중요한 진로 결정을 앞두고 담임목사님께만 조용히 기도를 부탁드립니다. (체험 모드 예시)",
        is_read_by_pastor: false,
        is_read_by_leader: false,
        created_at: new Date(now - 1000 * 60 * 120).toISOString(),
      },
    ],
    profileRequests: [
      {
        id: "demo-profile-1",
        member_id: "m-03",
        member_name: "박도현",
        requested_phone: "010-0000-3030",
        requested_photo_url: null,
        note: "휴대폰 번호가 변경되어 수정 부탁드립니다. (체험 모드 예시)",
        status: "pending",
        reviewed_at: null,
        created_at: new Date(now - 1000 * 60 * 90).toISOString(),
      },
    ],
  };
}

function readLocalYoram(): LocalYoramState {
  if (typeof window === "undefined") return createDemoLocalState();
  try {
    const raw = window.localStorage.getItem(LOCAL_YORAM_STORAGE_KEY);
    if (!raw) {
      const seed = createDemoLocalState();
      window.localStorage.setItem(LOCAL_YORAM_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<LocalYoramState>;
    const cards =
      Array.isArray(parsed.cards) && parsed.cards.length > 0
        ? parsed.cards
        : DEFAULT_YORAM_CARDS.map((c) => ({ ...c }));
    const bulletinCard = cards.find((c) => c.card_key === "bulletin");
    return {
      settings: normalizeYoramSettings(parsed.settings, bulletinCard),
      cards,
      bulletins: Array.isArray(parsed.bulletins) ? parsed.bulletins : [],
      prayers: Array.isArray(parsed.prayers) ? parsed.prayers : [],
      profileRequests: Array.isArray(parsed.profileRequests)
        ? parsed.profileRequests
        : [],
      churchPassword: parsed.churchPassword,
    };
  } catch {
    return createDemoLocalState();
  }
}

function writeLocalYoram(next: LocalYoramState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_YORAM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // localStorage 용량 초과 등은 호출부에서 안내
    throw new Error("브라우저 저장 공간이 부족합니다. 오래된 주보를 삭제해 주세요.");
  }
  emitYoramDataChanged();
}

/** Supabase에 아직 yoram_addon.sql 이 실행되지 않아 테이블이 없는 오류인지 판별 */
export function isMissingYoramTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string; details?: string };
  if (e.code === "42P01" || e.code === "PGRST205" || e.code === "42703") {
    return true;
  }
  const msg = `${e.message ?? ""} ${e.details ?? ""}`.toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  );
}

function normalizeYoutubeChannels(raw: unknown): YoramYoutubeChannel[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, idx) => ({
      id: typeof item.id === "string" && item.id ? item.id : `yt-${idx + 1}`,
      title: typeof item.title === "string" ? item.title : "",
      subtitle: typeof item.subtitle === "string" ? item.subtitle : "",
      url: typeof item.url === "string" ? item.url : "",
      icon: typeof item.icon === "string" && item.icon ? item.icon : "youtube",
      enabled: item.enabled !== false,
      sort_order:
        typeof item.sort_order === "number" ? item.sort_order : (idx + 1) * 10,
    }))
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** page_urls 컬럼 정규화 (배열 · 단일 URL 문자열 · JSON 문자열 모두 호환) */
function normalizeBulletinPageUrls(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((u: unknown): u is string => typeof u === "string" && u.trim() !== "");
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (u: unknown): u is string => typeof u === "string" && u.trim() !== ""
          );
        }
      } catch {
        // fall through
      }
    }
    return [trimmed];
  }
  return [];
}

export function normalizeYoramSettings(
  raw: unknown,
  bulletinCard?: Pick<YoramCard, "link_url"> | null
): YoramSettings {
  const row = (raw && typeof raw === "object" ? raw : {}) as Partial<YoramSettings>;
  const layout =
    row.youtube_layout === "row" ||
    row.youtube_layout === "grid2" ||
    row.youtube_layout === "auto"
      ? row.youtube_layout
      : DEFAULT_YORAM_SETTINGS.youtube_layout;
  const source =
    row.bulletin_source === "direct_upload" || row.bulletin_source === "google_drive"
      ? row.bulletin_source
      : DEFAULT_YORAM_SETTINGS.bulletin_source;
  const keepWeeks =
    typeof row.bulletin_keep_weeks === "number" &&
    row.bulletin_keep_weeks >= 1 &&
    row.bulletin_keep_weeks <= 52
      ? row.bulletin_keep_weeks
      : DEFAULT_YORAM_SETTINGS.bulletin_keep_weeks;

  const legacySplitSpread = row.bulletin_split_spread === true;
  const parsedFromCard = parseBulletinSplitConfig(bulletinCard, legacySplitSpread);
  const splitMode: YoramBulletinSplitMode =
    row.bulletin_split_mode === "single" ||
    row.bulletin_split_mode === "split2" ||
    row.bulletin_split_mode === "fold3_booklet"
      ? row.bulletin_split_mode
      : parsedFromCard.splitMode;
  const coverSheet: YoramBulletinCoverSheet =
    row.bulletin_cover_sheet === 2 || row.bulletin_cover_sheet === 1
      ? row.bulletin_cover_sheet
      : parsedFromCard.coverSheet;
  const templateOverlay = row.bulletin_template_overlay
    ? normalizeTemplateOverlay(row.bulletin_template_overlay)
    : parsedFromCard.templateOverlay;

  return {
    id: 1,
    enabled: row.enabled !== false,
    notice_banner_enabled: row.notice_banner_enabled === true,
    notice_banner_text: typeof row.notice_banner_text === "string" ? row.notice_banner_text : "",
    youtube_layout: layout,
    youtube_channels: normalizeYoutubeChannels(row.youtube_channels),
    bulletin_source: source,
    bulletin_drive_folder_id:
      typeof row.bulletin_drive_folder_id === "string" ? row.bulletin_drive_folder_id : "",
    bulletin_drive_api_key:
      typeof row.bulletin_drive_api_key === "string" ? row.bulletin_drive_api_key : "",
    bulletin_split_spread: splitMode === "split2",
    bulletin_split_mode: splitMode,
    bulletin_cover_sheet: coverSheet,
    bulletin_template_overlay: templateOverlay,
    bulletin_keep_weeks: keepWeeks,
    bible_reading_url_template:
      typeof row.bible_reading_url_template === "string" && row.bible_reading_url_template.trim()
        ? row.bible_reading_url_template
        : DEFAULT_YORAM_SETTINGS.bible_reading_url_template,
    bible_audio_url:
      typeof row.bible_audio_url === "string" &&
      row.bible_audio_url.trim() &&
      row.bible_audio_url.trim() !== LEGACY_BIBLE_AUDIO_URL
        ? row.bible_audio_url
        : DEFAULT_YORAM_SETTINGS.bible_audio_url,
    bible_plan_enabled: row.bible_plan_enabled !== false,
    bible_plan_year:
      typeof row.bible_plan_year === "number" && row.bible_plan_year >= 2024
        ? row.bible_plan_year
        : DEFAULT_YORAM_SETTINGS.bible_plan_year,
    homepage_url: typeof row.homepage_url === "string" ? row.homepage_url : "",
    offering_bank_name: typeof row.offering_bank_name === "string" ? row.offering_bank_name : "",
    offering_account_number:
      typeof row.offering_account_number === "string" ? row.offering_account_number : "",
    offering_account_holder:
      typeof row.offering_account_holder === "string" ? row.offering_account_holder : "",
    offering_note: typeof row.offering_note === "string" ? row.offering_note : "",
    updated_at: typeof row.updated_at === "string" ? row.updated_at : undefined,
  };
}

export interface YoramAdminBundle {
  ready: boolean;
  settings: YoramSettings;
  cards: YoramCard[];
  bulletins: YoramBulletin[];
  error?: string;
}

export async function loadYoramAdminBundle(
  dataMode: DataMode
): Promise<YoramAdminBundle> {
  if (dataMode === "local") {
    const state = readLocalYoram();
    return {
      ready: true,
      settings: state.settings,
      cards: [...state.cards].sort((a, b) => a.sort_order - b.sort_order),
      bulletins: [...state.bulletins].sort((a, b) =>
        b.bulletin_date.localeCompare(a.bulletin_date)
      ),
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      ready: false,
      settings: { ...DEFAULT_YORAM_SETTINGS },
      cards: DEFAULT_YORAM_CARDS,
      bulletins: [],
    };
  }

  const [settingsRes, cardsRes, bulletinsRes] = await Promise.all([
    client.from("yoram_settings").select("*").eq("id", 1).maybeSingle(),
    client
      .from("yoram_cards")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("card_key", { ascending: true }),
    client
      .from("yoram_bulletins")
      .select("*")
      .order("bulletin_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  if (
    isMissingYoramTableError(settingsRes.error) ||
    isMissingYoramTableError(cardsRes.error) ||
    isMissingYoramTableError(bulletinsRes.error)
  ) {
    return {
      ready: false,
      settings: { ...DEFAULT_YORAM_SETTINGS },
      cards: DEFAULT_YORAM_CARDS,
      bulletins: [],
    };
  }

  const firstErr = settingsRes.error || cardsRes.error || bulletinsRes.error;
  if (firstErr) {
    return {
      ready: true,
      settings: { ...DEFAULT_YORAM_SETTINGS },
      cards: [],
      bulletins: [],
      error: firstErr.message,
    };
  }

  const bulletins: YoramBulletin[] = (bulletinsRes.data ?? []).map((row) => ({
    id: String(row.id),
    bulletin_date: String(row.bulletin_date),
    title: String(row.title ?? ""),
    page_urls: normalizeBulletinPageUrls(row.page_urls),
    created_at: String(row.created_at ?? ""),
  }));

  const loadedCards = (cardsRes.data ?? []) as YoramCard[];
  const bulletinCard = loadedCards.find((c) => c.card_key === "bulletin");

  return {
    ready: true,
    settings: normalizeYoramSettings(settingsRes.data, bulletinCard),
    cards: loadedCards,
    bulletins,
  };
}

export async function saveYoramSettings(
  dataMode: DataMode,
  next: YoramSettings
): Promise<{ settings: YoramSettings; bulletinMetaLinkUrl: string }> {
  const splitMode: YoramBulletinSplitMode = next.bulletin_split_mode;
  const coverSheet: YoramBulletinCoverSheet =
    next.bulletin_cover_sheet === 2 ? 2 : 1;
  const templateOverlay = normalizeTemplateOverlay(next.bulletin_template_overlay);
  const bulletinMetaLinkUrl = serializeBulletinSplitConfig({
    splitMode,
    coverSheet,
    templateOverlay,
  });

  // 기존 yoram_settings 컬럼만 정확히 전송 (수동 SQL 없이 무중단 호환)
  const dbPayload = {
    id: 1,
    enabled: next.enabled,
    notice_banner_enabled: next.notice_banner_enabled,
    notice_banner_text: next.notice_banner_text.trim(),
    youtube_layout: next.youtube_layout,
    youtube_channels: next.youtube_channels.map((ch, idx) => ({
      ...ch,
      title: ch.title.trim(),
      subtitle: ch.subtitle.trim(),
      url: ch.url.trim(),
      sort_order: (idx + 1) * 10,
    })),
    bulletin_source: next.bulletin_source,
    bulletin_drive_folder_id: next.bulletin_drive_folder_id.trim(),
    bulletin_drive_api_key: next.bulletin_drive_api_key.trim(),
    bulletin_split_spread: splitMode === "split2",
    bulletin_keep_weeks: next.bulletin_keep_weeks,
    bible_reading_url_template:
      next.bible_reading_url_template.trim() ||
      DEFAULT_YORAM_SETTINGS.bible_reading_url_template,
    bible_audio_url:
      next.bible_audio_url.trim() || DEFAULT_YORAM_SETTINGS.bible_audio_url,
    bible_plan_enabled: next.bible_plan_enabled,
    bible_plan_year: next.bible_plan_year,
    homepage_url: next.homepage_url.trim(),
    offering_bank_name: next.offering_bank_name.trim(),
    offering_account_number: next.offering_account_number.trim(),
    offering_account_holder: next.offering_account_holder.trim(),
    offering_note: next.offering_note.trim(),
  };

  if (dataMode === "local") {
    const state = readLocalYoram();
    const saved: YoramSettings = {
      ...dbPayload,
      bulletin_split_mode: splitMode,
      bulletin_cover_sheet: coverSheet,
      bulletin_template_overlay: templateOverlay,
      updated_at: new Date().toISOString(),
    };
    const nextCards = state.cards.map((c) =>
      c.card_key === "bulletin" ? { ...c, link_url: bulletinMetaLinkUrl } : c
    );
    writeLocalYoram({ ...state, settings: saved, cards: nextCards });
    return { settings: saved, bulletinMetaLinkUrl };
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client
    .from("yoram_settings")
    .upsert(dbPayload, { onConflict: "id" })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  // 상세 분할 설정(splitMode · coverSheet)을 공개 테이블 yoram_cards('bulletin').link_url 에 무중단 병행 저장
  const { error: cardErr } = await client
    .from("yoram_cards")
    .update({ link_url: bulletinMetaLinkUrl })
    .eq("card_key", "bulletin");
  if (cardErr) {
    console.warn("[yoram] 주보 카드 분할 메타 저장 중 경고:", cardErr.message);
  }

  emitYoramDataChanged();
  return {
    settings: normalizeYoramSettings(data, { link_url: bulletinMetaLinkUrl }),
    bulletinMetaLinkUrl,
  };
}

export async function updateYoramCard(
  dataMode: DataMode,
  card: YoramCard
): Promise<YoramCard> {
  if (dataMode === "local") {
    const state = readLocalYoram();
    const updated = { ...card, updated_at: new Date().toISOString() };
    writeLocalYoram({
      ...state,
      cards: state.cards.map((c) => (c.id === card.id ? updated : c)),
    });
    return updated;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client
    .from("yoram_cards")
    .update({
      title: card.title.trim(),
      subtitle: card.subtitle.trim(),
      icon: card.icon,
      section: card.section,
      visibility: card.visibility,
      link_url: card.link_url.trim(),
      enabled: card.enabled,
      sort_order: card.sort_order,
    })
    .eq("id", card.id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as YoramCard;
}

export async function createYoramCard(
  dataMode: DataMode,
  input: Omit<YoramCard, "id" | "card_key" | "sort_order" | "updated_at"> & {
    sort_order: number;
  }
): Promise<YoramCard> {
  const cardKey = `custom_${Date.now().toString(36)}`;
  if (dataMode === "local") {
    const state = readLocalYoram();
    const created: YoramCard = {
      ...input,
      id: `local-${cardKey}`,
      card_key: cardKey,
      title: input.title.trim(),
      subtitle: input.subtitle.trim(),
      link_url: input.link_url.trim(),
      updated_at: new Date().toISOString(),
    };
    writeLocalYoram({ ...state, cards: [...state.cards, created] });
    return created;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client
    .from("yoram_cards")
    .insert({
      card_key: cardKey,
      title: input.title.trim(),
      subtitle: input.subtitle.trim(),
      icon: input.icon || "link",
      section: input.section,
      visibility: input.visibility,
      link_url: input.link_url.trim(),
      enabled: input.enabled,
      sort_order: input.sort_order,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as YoramCard;
}

export async function deleteYoramCard(
  dataMode: DataMode,
  id: string
): Promise<void> {
  if (dataMode === "local") {
    const state = readLocalYoram();
    writeLocalYoram({
      ...state,
      cards: state.cards.filter((c) => c.id !== id),
    });
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { error } = await client.from("yoram_cards").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function reorderYoramCards(
  dataMode: DataMode,
  orderedCards: YoramCard[]
): Promise<YoramCard[]> {
  const next = orderedCards.map((c, idx) => ({
    ...c,
    sort_order: (idx + 1) * 10,
  }));

  if (dataMode === "local") {
    const state = readLocalYoram();
    writeLocalYoram({ ...state, cards: next });
    return next;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  await Promise.all(
    next.map(async (c) => {
      const { error } = await client
        .from("yoram_cards")
        .update({ sort_order: c.sort_order })
        .eq("id", c.id);
      if (error) throw new Error(error.message);
    })
  );
  return next;
}

/** Storage 공개 URL에서 버킷 내 상대 경로 추출 */
function extractBulletinStoragePath(publicUrl: string): string | null {
  const marker = "/storage/v1/object/public/yoram-bulletins/";
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(publicUrl.slice(idx + marker.length).split("?")[0]);
}

export async function uploadYoramBulletin(
  dataMode: DataMode,
  params: {
    bulletinDate: string;
    title: string;
    files: File[];
    splitMode: YoramBulletinSplitMode;
    coverSheet: YoramBulletinCoverSheet;
    keepWeeks: number;
  }
): Promise<{ created: YoramBulletin; all: YoramBulletin[]; prunedCount: number }> {
  const pages = await processBulletinFiles(params.files, {
    splitMode: params.splitMode,
    coverSheet: params.coverSheet,
    maxWidth: dataMode === "cloud" ? 1280 : 760,
    quality: dataMode === "cloud" ? 0.82 : 0.72,
  });

  if (pages.length === 0) {
    throw new Error("변환된 주보 페이지가 없습니다.");
  }

  const keepLimit = Math.max(1, params.keepWeeks || 5);

  if (dataMode === "local") {
    const state = readLocalYoram();
    const created: YoramBulletin = {
      id: `local-bulletin-${Date.now().toString(36)}`,
      bulletin_date: params.bulletinDate,
      title: params.title.trim() || `${params.bulletinDate} 주보`,
      page_urls: pages.map((p) => p.dataUrl),
      created_at: new Date().toISOString(),
    };
    const merged = [created, ...state.bulletins].sort((a, b) =>
      b.bulletin_date.localeCompare(a.bulletin_date) ||
      b.created_at.localeCompare(a.created_at)
    );
    const kept = merged.slice(0, keepLimit);
    const prunedCount = Math.max(0, merged.length - kept.length);
    writeLocalYoram({ ...state, bulletins: kept });
    return { created, all: kept, prunedCount };
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const batchId = Date.now().toString(36);
  const pageUrls: string[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    const path = `${params.bulletinDate}/${batchId}-p${String(i + 1).padStart(2, "0")}.jpg`;
    const { error: uploadErr } = await client.storage
      .from("yoram-bulletins")
      .upload(path, pages[i].blob, {
        contentType: "image/jpeg",
        upsert: true,
      });
    if (uploadErr) {
      throw new Error(
        `주보 이미지 업로드에 실패했습니다: ${uploadErr.message}`
      );
    }
    const { data: urlData } = client.storage
      .from("yoram-bulletins")
      .getPublicUrl(path);
    pageUrls.push(urlData.publicUrl);
  }

  const { data: inserted, error: insertErr } = await client
    .from("yoram_bulletins")
    .insert({
      bulletin_date: params.bulletinDate,
      title: params.title.trim() || `${params.bulletinDate} 주보`,
      page_urls: pageUrls,
    })
    .select("*")
    .single();
  if (insertErr) throw new Error(insertErr.message);

  // 보관 주 수 초과분 자동 정리 (행 + Storage 이미지)
  const { data: allRows } = await client
    .from("yoram_bulletins")
    .select("*")
    .order("bulletin_date", { ascending: false })
    .order("created_at", { ascending: false });

  const normalizedAll: YoramBulletin[] = (allRows ?? []).map((row) => ({
    id: String(row.id),
    bulletin_date: String(row.bulletin_date),
    title: String(row.title ?? ""),
    page_urls: normalizeBulletinPageUrls(row.page_urls),
    created_at: String(row.created_at ?? ""),
  }));

  const toPrune = normalizedAll.slice(keepLimit);
  if (toPrune.length > 0) {
    const pathsToRemove = toPrune
      .flatMap((b) => b.page_urls)
      .map(extractBulletinStoragePath)
      .filter((p): p is string => Boolean(p));
    if (pathsToRemove.length > 0) {
      await client.storage.from("yoram-bulletins").remove(pathsToRemove);
    }
    await client
      .from("yoram_bulletins")
      .delete()
      .in(
        "id",
        toPrune.map((b) => b.id)
      );
  }

  const created: YoramBulletin = {
    id: String(inserted.id),
    bulletin_date: String(inserted.bulletin_date),
    title: String(inserted.title ?? ""),
    page_urls: pageUrls,
    created_at: String(inserted.created_at ?? ""),
  };

  return {
    created,
    all: normalizedAll.slice(0, keepLimit),
    prunedCount: toPrune.length,
  };
}

export async function deleteYoramBulletin(
  dataMode: DataMode,
  bulletin: YoramBulletin
): Promise<void> {
  if (dataMode === "local") {
    const state = readLocalYoram();
    writeLocalYoram({
      ...state,
      bulletins: state.bulletins.filter((b) => b.id !== bulletin.id),
    });
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const paths = bulletin.page_urls
    .map(extractBulletinStoragePath)
    .filter((p): p is string => Boolean(p));
  if (paths.length > 0) {
    await client.storage.from("yoram-bulletins").remove(paths);
  }
  const { error } = await client
    .from("yoram_bulletins")
    .delete()
    .eq("id", bulletin.id);
  if (error) throw new Error(error.message);
}

/** 등록된 2장 주보의 1장째·2장째 순서를 바꿈 (겉지 ↔ 속지 보정) */
export async function swapYoramBulletinPages(
  dataMode: DataMode,
  bulletin: YoramBulletin
): Promise<YoramBulletin> {
  if (bulletin.page_urls.length < 2) return bulletin;
  const nextUrls = [
    bulletin.page_urls[1],
    bulletin.page_urls[0],
    ...bulletin.page_urls.slice(2),
  ];

  if (dataMode === "local") {
    const state = readLocalYoram();
    const updated: YoramBulletin = { ...bulletin, page_urls: nextUrls };
    writeLocalYoram({
      ...state,
      bulletins: state.bulletins.map((b) => (b.id === bulletin.id ? updated : b)),
    });
    return updated;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client
    .from("yoram_bulletins")
    .update({ page_urls: nextUrls })
    .eq("id", bulletin.id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  return {
    id: String(data.id),
    bulletin_date: String(data.bulletin_date),
    title: String(data.title ?? ""),
    page_urls: normalizeBulletinPageUrls(data.page_urls),
    created_at: String(data.created_at ?? ""),
  };
}

/**
 * 주보 기본 바탕 이미지(1쪽 / 2쪽) 고해상도 업로드
 *  - 클라우드 모드: 가로 최대 2200px JPEG 압축 후 `yoram-bulletins/templates/` 경로에 업로드하고 공개 URL 반환
 *  - 로컬 체험 모드: 브라우저 저장 공간 보호를 위해 1100px JPEG data URL 반환
 */
export async function uploadYoramTemplateImage(
  dataMode: DataMode,
  slot: 1 | 2,
  file: File,
  previousUrl?: string
): Promise<string> {
  const compressed = await compressTemplateImage(file, {
    maxWidth: dataMode === "cloud" ? 2200 : 1100,
    quality: dataMode === "cloud" ? 0.88 : 0.78,
  });

  if (dataMode === "local") {
    return compressed.dataUrl;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const path = `templates/template-p${slot}-${Date.now().toString(36)}.jpg`;
  const { error: uploadErr } = await client.storage
    .from("yoram-bulletins")
    .upload(path, compressed.blob, {
      contentType: "image/jpeg",
      upsert: true,
    });
  if (uploadErr) {
    throw new Error(`바탕 이미지 업로드에 실패했습니다: ${uploadErr.message}`);
  }

  // 기존 바탕 이미지가 같은 버킷의 templates/ 아래에 있으면 정리
  if (previousUrl) {
    const prevPath = extractBulletinStoragePath(previousUrl);
    if (prevPath && prevPath.startsWith("templates/")) {
      await client.storage.from("yoram-bulletins").remove([prevPath]);
    }
  }

  const { data: urlData } = client.storage
    .from("yoram-bulletins")
    .getPublicUrl(path);
  return urlData.publicUrl;
}

/** 주보 기본 바탕 이미지 Storage 파일 정리 (삭제 버튼용) */
export async function deleteYoramTemplateImage(
  dataMode: DataMode,
  imageUrl: string
): Promise<void> {
  if (dataMode === "local" || !imageUrl) return;
  const client = getSupabaseClient();
  if (!client) return;
  const path = extractBulletinStoragePath(imageUrl);
  if (path && path.startsWith("templates/")) {
    await client.storage.from("yoram-bulletins").remove([path]);
  }
}

export interface YoramNotificationsResult {
  ready: boolean;
  prayers: YoramPrayerRequest[];
  profileRequests: YoramProfileRequest[];
}

export async function loadYoramNotifications(
  dataMode: DataMode,
  opts: {
    isAdmin: boolean;
    isLeader: boolean;
    leaderGroupId: string | null;
  }
): Promise<YoramNotificationsResult> {
  if (!opts.isAdmin && !opts.isLeader) {
    return { ready: true, prayers: [], profileRequests: [] };
  }

  if (dataMode === "local") {
    const state = readLocalYoram();
    const prayers = opts.isAdmin
      ? state.prayers
      : state.prayers.filter(
          (p) =>
            p.target === "pastor_and_leader" &&
            Boolean(opts.leaderGroupId) &&
            p.group_id === opts.leaderGroupId
        );
    const profileRequests = opts.isAdmin ? state.profileRequests : [];
    return {
      ready: true,
      prayers: [...prayers].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      profileRequests: [...profileRequests].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      ),
    };
  }

  const client = getSupabaseClient();
  if (!client) return { ready: false, prayers: [], profileRequests: [] };

  let prayerQuery = client
    .from("yoram_prayer_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(60);

  // 리더 단독(담임목사 아님): 서버 RLS + 클라이언트 필터 2중 차단 (pastor_only 절대 미조회)
  if (!opts.isAdmin && opts.isLeader) {
    if (!opts.leaderGroupId) {
      return { ready: true, prayers: [], profileRequests: [] };
    }
    prayerQuery = prayerQuery
      .eq("target", "pastor_and_leader")
      .eq("group_id", opts.leaderGroupId);
  }

  const [prayerRes, profileRes] = await Promise.all([
    prayerQuery,
    opts.isAdmin
      ? client
          .from("yoram_profile_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(60)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (
    isMissingYoramTableError(prayerRes.error) ||
    isMissingYoramTableError(profileRes.error)
  ) {
    return { ready: false, prayers: [], profileRequests: [] };
  }

  if (prayerRes.error || profileRes.error) {
    return { ready: true, prayers: [], profileRequests: [] };
  }

  return {
    ready: true,
    prayers: (prayerRes.data ?? []) as YoramPrayerRequest[],
    profileRequests: (profileRes.data ?? []) as YoramProfileRequest[],
  };
}

export async function markYoramPrayerRead(
  dataMode: DataMode,
  id: string,
  reader: "pastor" | "leader"
): Promise<void> {
  if (dataMode === "local") {
    const state = readLocalYoram();
    writeLocalYoram({
      ...state,
      prayers: state.prayers.map((p) =>
        p.id === id
          ? reader === "pastor"
            ? { ...p, is_read_by_pastor: true }
            : { ...p, is_read_by_leader: true }
          : p
      ),
    });
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const patch =
    reader === "pastor"
      ? { is_read_by_pastor: true }
      : { is_read_by_leader: true };
  const { error } = await client
    .from("yoram_prayer_requests")
    .update(patch)
    .eq("id", id);
  if (error) throw new Error(error.message);
  emitYoramDataChanged();
}

export async function reviewYoramProfileRequest(
  dataMode: DataMode,
  id: string,
  status: Extract<YoramProfileRequestStatus, "approved" | "rejected">
): Promise<void> {
  const reviewedAt = new Date().toISOString();
  if (dataMode === "local") {
    const state = readLocalYoram();
    writeLocalYoram({
      ...state,
      profileRequests: state.profileRequests.map((r) =>
        r.id === id ? { ...r, status, reviewed_at: reviewedAt } : r
      ),
    });
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { error } = await client
    .from("yoram_profile_requests")
    .update({ status, reviewed_at: reviewedAt })
    .eq("id", id);
  if (error) throw new Error(error.message);
  emitYoramDataChanged();
}

/** 담임목사 전용 RPC 오류를 화면에 보일 문장으로 바꿈 */
function pastorRpcError(error: { code?: string; message: string }): Error {
  // PGRST202: 이 기능이 들어간 yoram_addon.sql 을 아직 실행하지 않음
  return new Error(
    error.code === "PGRST202"
      ? "Supabase에서 최신 yoram_addon.sql을 실행한 뒤 쓸 수 있습니다."
      : error.message
  );
}

/** 지금 요람에 인증되어 있는 목록, 최근에 쓴 순서 (담임목사 전용) */
export async function loadYoramSessions(
  dataMode: DataMode
): Promise<YoramMemberSession[]> {
  if (dataMode === "local") return [];

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client.rpc("yoram_list_sessions");
  if (error) throw pastorRpcError(error);
  return (data ?? []) as YoramMemberSession[];
}

/** 한 성도의 요람 인증을 모두 끊고, 끊은 수를 돌려줌 (담임목사 전용) */
export async function cutYoramMemberSessions(
  dataMode: DataMode,
  memberId: string
): Promise<number> {
  if (dataMode === "local") return 0;

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client.rpc("yoram_cut_member_sessions", {
    p_member_id: memberId,
  });
  if (error) throw pastorRpcError(error);
  emitYoramDataChanged();
  return Number(data ?? 0);
}

/** 요람에 처음 인증할 때 묻는 교회 암호. 정하지 않았으면 빈 글자 (담임목사 전용) */
export async function loadYoramPassword(dataMode: DataMode): Promise<string> {
  if (dataMode === "local") return readLocalYoram().churchPassword ?? "";

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client.rpc("yoram_get_church_password");
  if (error) throw pastorRpcError(error);
  return String(data ?? "");
}

/** 교회 암호를 바꾸고 저장된 암호를 돌려줌. 빈 글자를 보내면 암호를 없앰 (담임목사 전용) */
export async function saveYoramPassword(
  dataMode: DataMode,
  password: string
): Promise<string> {
  if (dataMode === "local") {
    writeLocalYoram({ ...readLocalYoram(), churchPassword: password });
    return password;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client.rpc("yoram_set_church_password", {
    p_password: password,
  });
  if (error) throw pastorRpcError(error);
  return String(data ?? "");
}

/** 그해에 구약이나 신약을 다 읽은 성도 (담임목사 전용) */
export async function loadBibleFinishers(
  dataMode: DataMode,
  year: number
): Promise<YoramBibleFinisher[]> {
  if (dataMode === "local") {
    const now = new Date().toISOString();
    return [
      { member_id: "m-01", ot_done_at: now, nt_done_at: now },
      { member_id: "m-02", ot_done_at: null, nt_done_at: now },
    ];
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client.rpc("yoram_list_bible_finishers", {
    p_year: year,
  });
  if (error) throw pastorRpcError(error);
  return (data ?? []) as YoramBibleFinisher[];
}

/** 로컬 체험용: 성도별 읽은 장 수(구약, 신약)와 며칠 전에 체크했는지 */
const SAMPLE_BIBLE_PROGRESS: [string, number, number, number][] = [
  ["m-01", 929, 260, 0],
  ["m-02", 611, 260, 1],
  ["m-05", 402, 38, 0],
  ["m-06", 187, 0, 3],
  ["m-09", 0, 143, 1],
  ["m-10", 96, 12, 16],
  ["m-12", 7, 0, 34],
];

/** 그해에 요람에서 성경읽기를 체크한 성도의 읽기 현황 (담임목사 전용) */
export async function loadBibleProgress(
  dataMode: DataMode,
  year: number
): Promise<YoramBibleProgress[]> {
  if (dataMode === "local") {
    return SAMPLE_BIBLE_PROGRESS.map(
      ([member_id, ot_count, nt_count, daysAgo]) => ({
        member_id,
        ot_count,
        nt_count,
        last_checked_at: new Date(
          Date.now() - daysAgo * 86_400_000
        ).toISOString(),
      })
    );
  }

  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");

  const { data, error } = await client.rpc("yoram_list_bible_progress", {
    p_year: year,
  });
  if (error) throw pastorRpcError(error);
  return (data ?? []) as YoramBibleProgress[];
}
