export type ProfileVisibilityParseResult = { ok: true; is_public: boolean } | { ok: false };

/**
 * "Profilim herkese açık olsun" gönderiminin çalışma anı doğrulaması (T-109 · AC-7.2.1-01).
 * Yalnızca `"true"` ve `"false"` kabul edilir; başka her değer reddedilir.
 */
export function parseProfileVisibility(form_data: FormData): ProfileVisibilityParseResult {
  const raw = form_data.get("is_public");
  if (raw === "true") return { ok: true, is_public: true };
  if (raw === "false") return { ok: true, is_public: false };
  return { ok: false };
}

/** Bölüm bazında Göster/Gizle ayarları (T-110 · AC-7.2.2-01); `marketplace.profiles` kolon adları. */
export const PROFILE_SECTIONS = [
  "show_photo",
  "show_periods",
  "show_badges",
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
 * istemci `is_public` gibi başka bir kolonu bu yoldan değiştiremez.
 */
export function parseProfileSection(form_data: FormData): ProfileSectionParseResult {
  const section = form_data.get("section");
  const visible = parseBoolean(form_data.get("visible"));
  if (!isProfileSection(section) || visible === null) return { ok: false };
  return { ok: true, section, visible };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProductHiddenParseResult =
  { ok: true; product_id: string; hidden: boolean } | { ok: false };

/** "Bu üründe adım görünmesin" gönderimi (T-110 · AC-7.2.2-02): `product_id` UUID, `hidden` boolean. */
export function parseProductHidden(form_data: FormData): ProductHiddenParseResult {
  const product_id = form_data.get("product_id");
  const hidden = parseBoolean(form_data.get("hidden"));
  if (typeof product_id !== "string" || !UUID_PATTERN.test(product_id) || hidden === null) {
    return { ok: false };
  }
  return { ok: true, product_id: product_id.toLowerCase(), hidden };
}
