import { CHECKED_LINK_TYPES, type CheckedLinkType } from "@/shared/link-check/types";
import { normalizeText } from "@/shared/text";

/**
 * Ürün bağlantı türleri (T-058). Kodlar AGENTS.md · Alan sözlüğü'ndendir; Türkçe etiketler
 * `marketplace.link_types` tablosundan okunur. Ürün ekibi ve Program Ekibi aynı kümeyi kullanır;
 * `features/product-submission/links-types.ts` buradan yeniden dışa açar.
 */
export const LINK_TYPES = ["live_demo", "app_store", "play_store", "source_code", "docs"] as const;

export type LinkType = (typeof LINK_TYPES)[number];

export function isCheckedLinkType(type: LinkType): type is CheckedLinkType {
  return (CHECKED_LINK_TYPES as readonly LinkType[]).includes(type);
}

/**
 * Adres uzunluk üst sınırı. VARSAYIM: teknik güvenlik sınırı (tarayıcıların pratik sınırı); ADR'da
 * yoksa Tech Lead onayıyla kalıcılaşır.
 */
export const LINK_URL_MAX = 2048;

/** Adres hatası kodu. Ekrandaki metin kullanan modüldedir (ör. ürün formu `LINK_MESSAGES`). */
export type HttpsUrlError = "required" | "too_long" | "not_https" | "invalid";

export type HttpsUrlCheck = { ok: true; url: string } | { ok: false; error: HttpsUrlError };

/**
 * https adres kuralı (AC-1.2.2-02, AC-3.2.1-01): `https://` ile başlamalı, ayrıştırılabilmeli,
 * kullanıcı adı ya da parola içermemeli, genel bir alan adı olmalı. Dönen biçim: kırpılmış metin,
 * olduğu gibi (kullanıcının yazdığı adres). Ürün formu (T-009) ve vitrin (T-028) aynı kuralı kullanır.
 */
export function checkHttpsUrl(raw: string): HttpsUrlCheck {
  const value = normalizeText(raw);
  if (!value) return { ok: false, error: "required" };
  if ([...value].length > LINK_URL_MAX) return { ok: false, error: "too_long" };
  if (!/^https:\/\//i.test(value)) {
    return { ok: false, error: /^[a-z][a-z0-9+.-]*:/i.test(value) ? "not_https" : "invalid" };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: "invalid" };
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
    return { ok: false, error: "invalid" };
  }
  // Tek etiketli adlar (ör. https://intranet) geçerli bir genel adres değildir.
  if (!url.hostname.includes(".") && !url.hostname.startsWith("[")) {
    return { ok: false, error: "invalid" };
  }
  return { ok: true, url: value };
}

export type VideoReference = {
  provider: "youtube" | "loom" | "vimeo";
  id: string;
  url: string;
};

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const LOOM_ID = /^[A-Za-z0-9]{10,64}$/;
const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com"];
const LOOM_HOSTS = ["loom.com", "www.loom.com"];
const VIMEO_ID = /^[0-9]{1,12}$/;
const VIMEO_HOSTS = ["vimeo.com", "www.vimeo.com"];
const VIMEO_PLAYER_HOST = "player.vimeo.com";

/**
 * Tanıtım videosu (AC-1.2.2-04, T-157): yalnızca YouTube, Loom ya da Vimeo. Desteklenen biçimler:
 * youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, youtube.com/embed/ID,
 * loom.com/share/ID, loom.com/embed/ID, vimeo.com/ID, player.vimeo.com/video/ID. Kaydedilen biçim
 * tek tiptir (Tech Lead kararı: URL saklanır): `https://www.youtube.com/watch?v=ID`,
 * `https://www.loom.com/share/ID` ya da `https://vimeo.com/ID`. Vimeo'da liste dışı (gizlilik
 * anahtarlı: `vimeo.com/ID/HASH`, `?h=`) video kabul edilmez: DB biçimi (`is_valid_video_url`,
 * divizyon-veri T-157) yalnız kimliği taşır, anahtarsız oynatıcı açılmaz.
 * Vitrin oynatıcı adresini doğrulanmış kimlikten üretir (AC-3.2.1-02, T-028).
 */
export function parseVideoUrl(raw: string): VideoReference | null {
  const checked = checkHttpsUrl(raw);
  if (!checked.ok) return null;
  const url = new URL(checked.url);
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);

  let youtubeId: string | null = null;
  if (host === "youtu.be" && segments.length === 1) youtubeId = segments[0];
  if (YOUTUBE_HOSTS.includes(host)) {
    if (segments.length === 1 && segments[0] === "watch") youtubeId = url.searchParams.get("v");
    if (segments.length === 2 && (segments[0] === "shorts" || segments[0] === "embed")) {
      youtubeId = segments[1];
    }
  }
  if (youtubeId && YOUTUBE_ID.test(youtubeId)) {
    return {
      provider: "youtube",
      id: youtubeId,
      url: `https://www.youtube.com/watch?v=${youtubeId}`,
    };
  }

  if (LOOM_HOSTS.includes(host) && segments.length === 2) {
    const [kind, id] = segments;
    if ((kind === "share" || kind === "embed") && LOOM_ID.test(id)) {
      return { provider: "loom", id, url: `https://www.loom.com/share/${id}` };
    }
  }

  let vimeoId: string | null = null;
  if (VIMEO_HOSTS.includes(host) && segments.length === 1 && !url.searchParams.has("h")) {
    vimeoId = segments[0];
  }
  if (
    host === VIMEO_PLAYER_HOST &&
    segments.length === 2 &&
    segments[0] === "video" &&
    !url.searchParams.has("h")
  ) {
    vimeoId = segments[1];
  }
  if (vimeoId && VIMEO_ID.test(vimeoId)) {
    return { provider: "vimeo", id: vimeoId, url: `https://vimeo.com/${vimeoId}` };
  }
  return null;
}
