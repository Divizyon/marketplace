/**
 * Bağlantı ve tanıtım videosu doğrulaması (T-009 · AC-1.2.2-01, 02, 04). Saf modül: hem sunucuda
 * (server action, asıl kontrol) hem istemcide (kaydetmeden önce uyarı) kullanılır.
 * Doğrulama kütüphanesi henüz seçilmedi (AGENTS.md · Açık konular); `schemas.ts` gibi elle yazıldı.
 */
import { isCheckedLinkType } from "@/shared/product-rules/links";
import { normalizeText } from "./schemas";
import {
  LINK_TYPES,
  type LinkCheckStatus,
  type LinkFieldErrors,
  type LinkFieldName,
  type LinkType,
  type ProductLink,
  type ProductLinkInput,
  type ProductLinksDraft,
} from "./links-types";

/**
 * Bağlantı başlığı uzunluğu.
 * VARSAYIM: ADR v8 §4.3'teki değer doğrulanacak (Tech Lead'e soruldu); tek yerden değişir.
 */
export const LINK_TITLE_LIMITS = { min: 1, max: 60 } as const;

/**
 * Adres uzunluk üst sınırı. VARSAYIM: teknik güvenlik sınırı (tarayıcıların pratik sınırı); ADR'da
 * yoksa Tech Lead onayıyla kalıcılaşır.
 */
export const LINK_URL_MAX = 2048;

export const linkFieldName = (type: LinkType, part: "title" | "url"): LinkFieldName =>
  `link.${type}.${part}`;

/** Formdaki gizli alanlar: ürün kimliği ve koşullu kaydın sürümü (`updated_at`). */
export const LINK_VERSION_FIELDS = { id: "product_id", updatedAt: "updated_at" } as const;

export const VIDEO_FIELD = "video_url" satisfies LinkFieldName;

export const LINK_MESSAGES = {
  titleRequired: "Başlık zorunludur.",
  titleTooLong: `Başlık en fazla ${LINK_TITLE_LIMITS.max} karakter olabilir.`,
  urlRequired: "Adres zorunludur.",
  urlInvalid: "Geçerli bir adres girin (ör. https://ornek.com).",
  urlNotHttps: "Adres https:// ile başlamalıdır.",
  urlTooLong: `Adres en fazla ${LINK_URL_MAX} karakter olabilir.`,
  typeInvalid: "Geçersiz bağlantı türü.",
  videoInvalid:
    "Tanıtım videosu yalnızca YouTube ya da Loom bağlantısı olabilir; dosya yüklenmez (ör. https://www.youtube.com/watch?v=… ya da https://www.loom.com/share/…).",
} as const;

export type UrlCheck = { ok: true; url: string } | { ok: false; error: string };

/**
 * https adres kuralı (AC-1.2.2-02): `https://` ile başlamalı, ayrıştırılabilmeli, kullanıcı adı ya da
 * parola içermemeli. Kaydedilen biçim: kırpılmış metin, olduğu gibi (kullanıcının yazdığı adres).
 */
export function checkHttpsUrl(raw: string): UrlCheck {
  const value = normalizeText(raw);
  if (!value) return { ok: false, error: LINK_MESSAGES.urlRequired };
  if ([...value].length > LINK_URL_MAX) return { ok: false, error: LINK_MESSAGES.urlTooLong };
  if (!/^https:\/\//i.test(value)) {
    return /^[a-z][a-z0-9+.-]*:/i.test(value)
      ? { ok: false, error: LINK_MESSAGES.urlNotHttps }
      : { ok: false, error: LINK_MESSAGES.urlInvalid };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: LINK_MESSAGES.urlInvalid };
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
    return { ok: false, error: LINK_MESSAGES.urlInvalid };
  }
  // Tek etiketli adlar (ör. https://intranet) geçerli bir genel adres değildir.
  if (!url.hostname.includes(".") && !url.hostname.startsWith("[")) {
    return { ok: false, error: LINK_MESSAGES.urlInvalid };
  }
  return { ok: true, url: value };
}

export type VideoReference = { provider: "youtube" | "loom"; id: string; url: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const LOOM_ID = /^[A-Za-z0-9]{10,64}$/;
const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com"];
const LOOM_HOSTS = ["loom.com", "www.loom.com"];

/**
 * Tanıtım videosu (AC-1.2.2-04): yalnızca YouTube ya da Loom. Desteklenen biçimler:
 * youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, youtube.com/embed/ID,
 * loom.com/share/ID, loom.com/embed/ID. Kaydedilen biçim tek tiptir (Tech Lead kararı: URL saklanır):
 * `https://www.youtube.com/watch?v=ID` ya da `https://www.loom.com/share/ID`.
 * Sayfa içinde oynatma (embed) vitrin detay task'ındadır (AC-3.1.1-02); kimlik oradan da okunur.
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
  return null;
}

export type LinksValidation =
  { ok: true; data: ProductLinksDraft } | { ok: false; fieldErrors: LinkFieldErrors };

function read(formData: FormData, name: string): string {
  const raw = formData.get(name);
  return typeof raw === "string" ? normalizeText(raw) : "";
}

/**
 * Bağlantı formunu doğrular (AC-1.2.2-01, 02, 04). Form her tür için en fazla bir başlık + adres
 * çifti taşır (`link.<tür>.title`, `link.<tür>.url`); bu yüzden her türden en fazla 1 bağlantı olur.
 * İkisi de boş satır "bağlantı yok" demektir (silme). Biri doluysa ikisi de zorunludur.
 *
 * `allowedTypes`: sunucuda `link_types` tablosundan okunan kodlar (ekran atlansa da yalnızca bunlar
 * kaydedilir). Tabloda olmayan türün alanı gönderilmişse kayıt engellenir.
 */
export function parseProductLinks(
  formData: FormData,
  allowedTypes: readonly LinkType[],
): LinksValidation {
  const fieldErrors: LinkFieldErrors = {};
  const links: ProductLinkInput[] = [];

  for (const type of LINK_TYPES) {
    const titleField = linkFieldName(type, "title");
    const urlField = linkFieldName(type, "url");
    const title = read(formData, titleField);
    const rawUrl = read(formData, urlField);
    if (!title && !rawUrl) continue;

    if (!allowedTypes.includes(type)) {
      fieldErrors[urlField] = LINK_MESSAGES.typeInvalid;
      continue;
    }

    if (!title) fieldErrors[titleField] = LINK_MESSAGES.titleRequired;
    else if ([...title].length > LINK_TITLE_LIMITS.max) {
      fieldErrors[titleField] = LINK_MESSAGES.titleTooLong;
    }

    const url = checkHttpsUrl(rawUrl);
    if (!url.ok) fieldErrors[urlField] = url.error;

    if (title && url.ok && !fieldErrors[titleField]) {
      links.push({ link_type: type, title, url: url.url });
    }
  }

  const rawVideo = read(formData, VIDEO_FIELD);
  let video_url: string | null = null;
  if (rawVideo) {
    const video = parseVideoUrl(rawVideo);
    if (video) video_url = video.url;
    else fieldErrors[VIDEO_FIELD] = LINK_MESSAGES.videoInvalid;
  }

  return Object.keys(fieldErrors).length
    ? { ok: false, fieldErrors }
    : { ok: true, data: { links, video_url } };
}

/** `isCheckedLinkType` `shared/product-rules/links.ts`'tedir (T-058); buradan da dışa açılır. */
export { isCheckedLinkType };

/**
 * Gönderim kuralı (AC-1.2.2-01): en az 1 çalışan (`ok`) Canlı Demo, App Store ya da Play Store
 * bağlantısı. Saf fonksiyon; gönderim akışı (T-014) sunucuda kontrolü yeniden çalıştırdıktan sonra
 * bunu çağırır (B-15: "gönderim anında sunucu kontrolü yeniden yapar").
 */
export function hasWorkingPrimaryLink(
  links: readonly Pick<ProductLink, "link_type" | "check_status">[],
): boolean {
  return links.some((link) => isCheckedLinkType(link.link_type) && link.check_status === "ok");
}

/** Veritabanındaki `check_status` metnini uygulama tipine çevirir; bilinmeyen değer "kontrol edilmedi". */
export function toLinkCheckStatus(value: string | null): LinkCheckStatus | null {
  return value === "ok" || value === "failed" ? value : null;
}

export function isLinkType(value: string): value is LinkType {
  return (LINK_TYPES as readonly string[]).includes(value);
}
