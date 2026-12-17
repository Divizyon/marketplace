import { read_crop } from "@/shared/images/crop-form";
import type { CropArea } from "@/shared/images/types";
import { normalizeText } from "@/shared/text";
import { count_characters, REASON_MAX, STORY_MAX } from "./rules";
import type { IdentityInput, TeamIdentityField, TeamImageKind } from "./types";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const UUID_PATTERN = new RegExp(`^${UUID}$`);
const FILE_PATTERN = new RegExp(`^${UUID}\\.(jpg|jpeg|png|webp)$`);
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/;

export const INVALID_FORM = "Form okunamadı. Sayfayı yenileyip tekrar deneyin.";

export function is_team_id(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

type Parsed<T> = { ok: true; data: T } | { ok: false; error: string; story_error?: string };

/** Görsel yolu ekibin kendi klasöründe olmalı; boş değer görseli kaldırır. */
function read_path(form_data: FormData, name: string, team_id: string): string | null | undefined {
  const value = form_data.get(name);
  if (value === "") return null;
  if (typeof value !== "string" || !value.startsWith(`${team_id}/`)) return undefined;
  return FILE_PATTERN.test(value.slice(team_id.length + 1)) ? value : undefined;
}

/** Kimlik formunun çalışma anı doğrulaması (AC-7.3.2-01…03). */
export function parse_identity_form(team_id: string, form_data: FormData): Parsed<IdentityInput> {
  const expected_updated_at = form_data.get("expected_updated_at");
  const raw_story = form_data.get("story");
  const logo_path = read_path(form_data, "logo_path", team_id);
  const cover_path = read_path(form_data, "cover_path", team_id);
  if (
    typeof expected_updated_at !== "string" ||
    !TIMESTAMP.test(expected_updated_at) ||
    typeof raw_story !== "string" ||
    logo_path === undefined ||
    cover_path === undefined
  ) {
    return { ok: false, error: INVALID_FORM };
  }
  const story = normalizeText(raw_story);
  if (count_characters(story) > STORY_MAX) {
    const story_error = `Hikâye en fazla ${STORY_MAX} karakter olabilir.`;
    return { ok: false, error: story_error, story_error };
  }
  return { ok: true, data: { expected_updated_at, logo_path, cover_path, story: story || null } };
}

const FIELDS: readonly TeamIdentityField[] = ["logo", "cover", "story"];

/** Program Ekibi'nin kaldırma formu (AC-7.3.2-04). */
export function parse_removal_form(
  form_data: FormData,
): Parsed<{ fields: TeamIdentityField[]; reason: string | null }> {
  const selected = form_data.getAll("fields");
  const fields = FIELDS.filter((field) => selected.includes(field));
  if (fields.length === 0) return { ok: false, error: "Kaldırılacak içeriği seçin." };
  const raw_reason = form_data.get("reason");
  const reason = typeof raw_reason === "string" ? normalizeText(raw_reason) : "";
  if (count_characters(reason) > REASON_MAX) {
    return { ok: false, error: `Gerekçe en fazla ${REASON_MAX} karakter olabilir.` };
  }
  return { ok: true, data: { fields, reason: reason || null } };
}

/** Yükleme isteği: tür, tek dosya ve kırpma alanı. Alanın kurala uyması görsel açılınca denetlenir. */
export function parse_team_image(
  form_data: FormData,
): Parsed<{ kind: TeamImageKind; file: File; crop: CropArea }> {
  const kind = form_data.get("kind");
  const file = form_data.get("file");
  const crop = read_crop(form_data);
  if (kind !== "logo" && kind !== "cover") return { ok: false, error: INVALID_FORM };
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Yüklenecek dosya bulunamadı." };
  }
  if (!crop) return { ok: false, error: "Seçilen alan geçersiz. Alanı yeniden seçin." };
  return { ok: true, data: { kind, file, crop } };
}
