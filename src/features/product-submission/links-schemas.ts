/**
 * Bağlantı ve tanıtım videosu doğrulaması (T-009 · AC-1.2.2-01, 02, 04). Saf modül: hem sunucuda
 * (server action, asıl kontrol) hem istemcide (kaydetmeden önce uyarı) kullanılır.
 * Doğrulama kütüphanesi henüz seçilmedi (AGENTS.md · Açık konular); `schemas.ts` gibi elle yazıldı.
 */
import {
  checkHttpsUrl as checkSharedHttpsUrl,
  isCheckedLinkType,
  LINK_URL_MAX,
  parseVideoUrl,
  type HttpsUrlError,
} from "@/shared/product-rules/links";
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
 * Adres kuralı, uzunluk sınırı ve tanıtım videosu ayrıştırıcısı `@/shared/product-rules/links`'tedir
 * (T-028: vitrin de kullanır). Buradan da dışa açılır, importlar değişmez.
 */
export { LINK_URL_MAX, parseVideoUrl };
export type { VideoReference } from "@/shared/product-rules/links";

export const linkFieldName = (type: LinkType, part: "title" | "url"): LinkFieldName =>
  `link.${type}.${part}`;

/** Formdaki gizli alanlar: ürün kimliği ve koşullu kaydın sürümü (`updated_at`). */
export const LINK_VERSION_FIELDS = { id: "product_id", updatedAt: "updated_at" } as const;

/**
 * Yayındaki üründe formun gizli alanları: ürün kimliği ve açık taslak revizyonun sürümü (boş =
 * açık revizyon yok). Adlar revizyon formuyla aynıdır (`revision-schemas.ts`).
 */
export const LINK_REVISION_VERSION_FIELDS = {
  id: "product_id",
  revisionUpdatedAt: "revision_updated_at",
} as const;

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
    "Tanıtım videosu yalnızca YouTube, Loom ya da Vimeo bağlantısı olabilir; dosya yüklenmez (ör. https://www.youtube.com/watch?v=…, https://www.loom.com/share/… ya da https://vimeo.com/…).",
} as const;

export type UrlCheck = { ok: true; url: string } | { ok: false; error: string };

const URL_ERROR_MESSAGES: Record<HttpsUrlError, string> = {
  required: LINK_MESSAGES.urlRequired,
  too_long: LINK_MESSAGES.urlTooLong,
  not_https: LINK_MESSAGES.urlNotHttps,
  invalid: LINK_MESSAGES.urlInvalid,
};

/**
 * https adres kuralı (AC-1.2.2-02). Kural `@/shared/product-rules/links`'tedir; burada yalnızca
 * hata kodu forma özel metne çevrilir. Kaydedilen biçim: kırpılmış metin, olduğu gibi.
 */
export function checkHttpsUrl(raw: string): UrlCheck {
  const checked = checkSharedHttpsUrl(raw);
  return checked.ok ? checked : { ok: false, error: URL_ERROR_MESSAGES[checked.error] };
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
