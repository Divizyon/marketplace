import { normalizeText } from "@/shared/text";

/** Bölüm bazında Göster/Gizle ayarları (T-110 · AC-7.2.2-01); `marketplace.profiles` kolon adları. */
export const PROFILE_SECTIONS = [
  "show_photo",
  "show_periods",
  "show_collaborators",
  "show_timeline",
] as const;

export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export type ProfileSectionParseResult =
  { ok: true; section: ProfileSection; visible: boolean } | { ok: false };

function parseBoolean(raw: FormDataEntryValue | null): boolean | null {
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

function isProfileSection(value: unknown): value is ProfileSection {
  return typeof value === "string" && (PROFILE_SECTIONS as readonly string[]).includes(value);
}

/**
 * Tek bir bölümün Göster/Gizle gönderimi. Bölüm adı yalnız sabit listeden kabul edilir; böylece
 * istemci başka bir kolonu bu yoldan değiştiremez.
 */
export function parseProfileSection(form_data: FormData): ProfileSectionParseResult {
  const section = form_data.get("section");
  const visible = parseBoolean(form_data.get("visible"));
  if (!isProfileSection(section) || visible === null) return { ok: false };
  return { ok: true, section, visible };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Öne çıkan seçimindeki alanlar, sırasıyla (1–3; veritabanında `position`). */
export const FEATURED_FIELDS = ["featured_1", "featured_2", "featured_3"] as const;

export type FeaturedProductsParseResult = { ok: true; product_ids: string[] } | { ok: false };

/**
 * Öne çıkan ürün seçimi (T-111 · AC-7.1.1-04): en fazla 3 alan; boş değer "seçilmedi". Dolu değerler
 * UUID olmalı ve tekrarlanmamalı. Boş alanlar atlanır, sıra kalanlarla 1'den başlar.
 */
export function parseFeaturedProducts(form_data: FormData): FeaturedProductsParseResult {
  const product_ids: string[] = [];
  for (const field of FEATURED_FIELDS) {
    const raw = form_data.get(field);
    if (raw === null || raw === "") continue;
    if (typeof raw !== "string" || !UUID_PATTERN.test(raw)) return { ok: false };
    const product_id = raw.toLowerCase();
    if (product_ids.includes(product_id)) return { ok: false };
    product_ids.push(product_id);
  }
  return { ok: true, product_ids };
}

/** Karakter sınırları (AC-7.1.1-02; `profiles_headline_length`, `profiles_bio_length`). */
export const HEADLINE_MAX = 80;
export const BIO_MAX = 300;

export type ProfileAboutParseResult =
  | { ok: true; headline: string | null; bio: string | null }
  | { ok: false; field_errors: { headline?: string; bio?: string } };

/** Kısa başlık (tek satır) ve Hakkında yazısı (T-194); boş bırakılan alan `null` olur. */
export function parseProfileAbout(form_data: FormData): ProfileAboutParseResult {
  const text = (field: string) => {
    const raw = form_data.get(field);
    return typeof raw === "string" ? normalizeText(raw) : "";
  };
  const headline = text("headline").replace(/\s+/g, " ");
  const bio = text("bio");
  const field_errors: { headline?: string; bio?: string } = {};
  if ([...headline].length > HEADLINE_MAX) {
    field_errors.headline = `Kısa başlık en fazla ${HEADLINE_MAX} karakter olabilir.`;
  }
  if ([...bio].length > BIO_MAX) {
    field_errors.bio = `Hakkında yazısı en fazla ${BIO_MAX} karakter olabilir.`;
  }
  if (field_errors.headline || field_errors.bio) return { ok: false, field_errors };
  return { ok: true, headline: headline || null, bio: bio || null };
}
