/**
 * Koleksiyon alanlarının çalışma anı doğrulaması (AC-8.1.1-01). İstemci ve sunucu aynı kuralı
 * kullanır; ekran kontrolleri atlansa da geçersiz kayıt sunucuda durur. Metin yardımcıları
 * features/selection/schemas.ts ile aynıdır (feature'lar arası import yasak; shared'a taşımak ayrı iş).
 */
import { normalizeRaw, normalizeText } from "@/shared/text";
import { read_collection_area } from "./area";
import { read_color_theme } from "./color-theme";
import {
  COLLECTION_LIMITS,
  is_collection_kind,
  type CollectionFieldErrors,
  type CollectionFormValues,
  type CollectionInput,
} from "./types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}[T ]([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/;

export function is_uuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** `updated_at` olduğu gibi geri gider; burada yalnızca biçimi denetlenir. */
export function is_timestamp(value: string): boolean {
  return TIMESTAMP_PATTERN.test(value) && !Number.isNaN(Date.parse(value));
}

/** Kırpılmış metnin karakter (kod noktası) sayısı. */
export function count_chars(value: string): number {
  return [...normalizeText(value)].length;
}

/** Kırpılmış uzunluğu `max`'ı aşan metni sondan keser. */
export function clamp_to_limit(value: string, max: number): string {
  const raw = normalizeRaw(value);
  if (count_chars(raw) <= max) return raw;
  const chars = [...raw];
  const leading = chars.length - [...raw.trimStart()].length;
  return chars.slice(0, leading + max).join("");
}

function read_string(form_data: FormData, name: string): string {
  const raw = form_data.get(name);
  return typeof raw === "string" ? raw : "";
}

/** `key`: oluşturmada form anahtarı, düzenlemede koleksiyon kimliği. Değerler olduğu gibi döner. */
export function read_collection_form(form_data: FormData): {
  key: string;
  updated_at: string;
  values: CollectionFormValues;
} {
  return {
    key: read_string(form_data, "key").trim(),
    updated_at: read_string(form_data, "updated_at").trim(),
    values: {
      title: read_string(form_data, "title"),
      description: read_string(form_data, "description"),
      story_markdown: read_string(form_data, "story_markdown"),
      color_theme: read_string(form_data, "color_theme").trim(),
      area: read_string(form_data, "area").trim(),
      kind: read_string(form_data, "kind").trim(),
      sprint_id: read_string(form_data, "sprint_id").trim(),
      period_id: read_string(form_data, "period_id").trim(),
    },
  };
}

function title_error(title: string): string | undefined {
  const { title_min, title_max } = COLLECTION_LIMITS;
  const count = count_chars(title);
  if (count === 0) return "Başlık gir.";
  if (count < title_min) return `Başlık en az ${title_min} karakter olmalı, şu an ${count}.`;
  if (count > title_max) return `Başlık en fazla ${title_max} karakter olabilir, şu an ${count}.`;
  return undefined;
}

/** Küratör notu düz metindir; boş not `null` olur ve kayıtlı notu siler (AC-8.1.3-02). */
export function validate_curator_note(
  value: string,
): { ok: true; note: string | null } | { ok: false; error: string } {
  const { curator_note_max } = COLLECTION_LIMITS;
  const count = count_chars(value);
  return count > curator_note_max
    ? { ok: false, error: `Not en fazla ${curator_note_max} karakter olabilir, şu an ${count}.` }
    : { ok: true, note: normalizeText(value) || null };
}

export type CollectionValidation =
  { ok: true; data: CollectionInput } | { ok: false; fieldErrors: CollectionFieldErrors };

/** Türün istemediği sprint ya da dönem değeri yok sayılır (veritabanı kuralı: yalnız kendi türünde). */
export function validate_collection(values: CollectionFormValues): CollectionValidation {
  const fieldErrors: CollectionFieldErrors = {};
  const title = title_error(values.title);
  if (title) fieldErrors.title = title;

  const { description_max, story_max } = COLLECTION_LIMITS;
  const description_count = count_chars(values.description);
  if (description_count > description_max) {
    fieldErrors.description = `Kısa açıklama en fazla ${description_max} karakter olabilir, şu an ${description_count}.`;
  }

  const story_count = count_chars(values.story_markdown);
  if (story_count > story_max) {
    fieldErrors.story_markdown = `Hikâye en fazla ${story_max} karakter olabilir, şu an ${story_count}.`;
  }

  const color_theme = read_color_theme(values.color_theme);
  if (values.color_theme !== "" && color_theme === null) {
    fieldErrors.color_theme = "Listeden bir renk teması seç.";
  }

  const area = read_collection_area(values.area);
  if (values.area !== "" && area === null) fieldErrors.area = "Listeden bir alan seç.";

  const { kind } = values;
  const sprint_id = /^[1-9]\d{0,14}$/.test(values.sprint_id) ? Number(values.sprint_id) : null;
  const period_id = is_uuid(values.period_id) ? values.period_id : null;
  if (!is_collection_kind(kind)) fieldErrors.kind = "Koleksiyon türünü seç.";
  if (kind === "sprint" && sprint_id === null) fieldErrors.sprint_id = "Sprint seç.";
  if (kind === "period" && period_id === null) fieldErrors.period_id = "Dönem seç.";

  if (!is_collection_kind(kind) || Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }
  return {
    ok: true,
    data: {
      title: normalizeText(values.title),
      description: normalizeText(values.description) || null,
      story_markdown: normalizeText(values.story_markdown) || null,
      color_theme,
      area,
      kind,
      sprint_id: kind === "sprint" ? sprint_id : null,
      period_id: kind === "period" ? period_id : null,
    },
  };
}
