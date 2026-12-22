/**
 * Seçki alanlarının çalışma anı doğrulaması (AC-4.1.1-02, AC-4.1.1-04). İstemci ve sunucu aynı
 * kuralı kullanır; sunucu ekran kontrolleri atlansa da geçersiz kaydı reddeder.
 * Kurallar veritabanıyla aynıdır (divizyon-veri #220 · assert_selection_fields): başlık kırpılmış
 * hâliyle 3–100, kısa açıklama en fazla 300 karakter, etkinlik tarihi zorunlu.
 * Geçmiş tarih burada hata değildir; yalnızca uyarıdır (warnings.ts · AC-4.1.1-03). Aynı başlık engellenir
 * ama başka seçkilere bakmayı gerektirdiği için sunucuda ve veritabanında denetlenir (titles.ts · T-170).
 */
import { normalizeRaw, normalizeText } from "@/shared/text";
import {
  COPY_TITLE_AUTO_FIELD,
  SELECTION_LIMITS,
  type SelectionFieldErrors,
  type SelectionFormValues,
  type SelectionInput,
} from "./types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Sayaçta ve sınırda kullanılan uzunluk: kırpılmış metnin karakter (kod noktası) sayısı. */
export function countChars(value: string): number {
  return [...normalizeText(value)].length;
}

/** Yazarken ve yapıştırırken sınır: kırpılmış uzunluğu `max`'ı aşan metni sondan keser. */
export function clampToLimit(value: string, max: number): string {
  const raw = normalizeRaw(value);
  if (countChars(raw) <= max) return raw;
  const chars = [...raw];
  const leading = chars.length - [...raw.trimStart()].length;
  return chars.slice(0, leading + max).join("");
}

/** `YYYY-MM-DD` biçiminde ve takvimde gerçekten var olan bir gün mü (ör. 2026-02-30 değil)? */
export function isValidDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** Postgres `timestamptz` metni (ör. `2026-12-12T10:00:00.123456+00:00`); saat dilimi zorunlu. */
const TIMESTAMP_PATTERN =
  /^(\d{4}-\d{2}-\d{2})[T ]([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/;

/**
 * Formdaki sürüm bilgisi (`updated_at`) geçerli bir zaman damgası mı (AC-4.1.3-05)? Değer
 * çevrilmeden, olduğu gibi `p_updated_at`'e gider; burada yalnızca biçimi denetlenir.
 */
export function isTimestamp(value: string): boolean {
  const match = TIMESTAMP_PATTERN.exec(value);
  return match !== null && isValidDate(match[1]);
}

function readString(formData: FormData, name: string): string {
  const raw = formData.get(name);
  return typeof raw === "string" ? raw : "";
}

/** Form verisini okur; değerler olduğu gibi döner ki hata dönüşünde form korunabilsin. */
export function readSelectionForm(formData: FormData): {
  id: string;
  values: SelectionFormValues;
} {
  return {
    id: readString(formData, "id").trim(),
    values: {
      title: readString(formData, "title"),
      description: readString(formData, "description"),
      event_date: readString(formData, "event_date").trim(),
    },
  };
}

/** Düzenleme formu: seçki alanlarına ek olarak ekranın yüklediği sürüm (T-066 · AC-4.1.3-05). */
export function readSelectionUpdateForm(formData: FormData): {
  id: string;
  updated_at: string;
  values: SelectionFormValues;
} {
  const { id, values } = readSelectionForm(formData);
  return { id, updated_at: readString(formData, "updated_at").trim(), values };
}

function titleError(title: string): string | undefined {
  const count = countChars(title);
  if (count === 0) return "Başlık gir.";
  if (count < SELECTION_LIMITS.title_min) {
    return `Başlık en az ${SELECTION_LIMITS.title_min} karakter olmalı, şu an ${count}.`;
  }
  if (count > SELECTION_LIMITS.title_max) {
    return `Başlık en fazla ${SELECTION_LIMITS.title_max} karakter olabilir, şu an ${count}.`;
  }
  return undefined;
}

function descriptionError(description: string): string | undefined {
  const count = countChars(description);
  if (count > SELECTION_LIMITS.description_max) {
    return `Kısa açıklama en fazla ${SELECTION_LIMITS.description_max} karakter olabilir, şu an ${count}.`;
  }
  return undefined;
}

function eventDateError(eventDate: string): string | undefined {
  if (!eventDate) return "Etkinlik tarihini seç.";
  if (!isValidDate(eventDate)) return "Geçerli bir etkinlik tarihi seç.";
  return undefined;
}

export type TitleValidation = { ok: true; title: string } | { ok: false; error: string };

/**
 * Yalnız başlık (T-170 · arşivden geri getirmede yeni ad): oluşturmadaki sınırla aynı, 3–100 karakter.
 * Geçerliyse kırpılmış başlık döner.
 */
export function validateSelectionTitle(value: string): TitleValidation {
  const error = titleError(value);
  return error ? { ok: false, error } : { ok: true, title: normalizeText(value) };
}

export type NoteValidation = { ok: true; note: string | null } | { ok: false; error: string };

/**
 * Seçkideki ürün notu (AC-4.1.2-05): düz metin, kırpılmış hâliyle en fazla 500 karakter.
 * Boş not `null` döner; kayıtta notu siler (`set_selection_product_note` boş metni silme sayar).
 * Not HTML'e çevrilmez; ekranda metin olarak gösterilir.
 */
export function validateNote(value: string): NoteValidation {
  const count = countChars(value);
  if (count > SELECTION_LIMITS.note_max) {
    return {
      ok: false,
      error: `Not en fazla ${SELECTION_LIMITS.note_max} karakter olabilir, şu an ${count}.`,
    };
  }
  const note = normalizeText(value);
  return { ok: true, note: note.length ? note : null };
}

export type SelectionValidation =
  { ok: true; data: SelectionInput } | { ok: false; fieldErrors: SelectionFieldErrors };

/** Alanları doğrular; geçerliyse kaydedilecek biçimi döner, değilse alan bazında hata metinleri. */
export function validateSelection(values: SelectionFormValues): SelectionValidation {
  const fieldErrors: SelectionFieldErrors = {};
  const title = titleError(values.title);
  const description = descriptionError(values.description);
  const eventDate = eventDateError(values.event_date);
  if (title) fieldErrors.title = title;
  if (description) fieldErrors.description = description;
  if (eventDate) fieldErrors.event_date = eventDate;

  if (Object.keys(fieldErrors).length) return { ok: false, fieldErrors };

  const descriptionText = normalizeText(values.description);
  return {
    ok: true,
    data: {
      title: normalizeText(values.title),
      description: descriptionText.length ? descriptionText : null,
      event_date: values.event_date,
    },
  };
}

/** Kopyalama formu (T-070): yeni seçkinin id'si, kaynak seçki, başlık ve etkinlik tarihi. */
export function readSelectionCopyForm(formData: FormData): {
  id: string;
  source_id: string;
  /** Başlık varsayılan öneri olarak kaldı: veritabanı benzersiz "(Kopya N)" adını seçer (T-170). */
  title_auto: boolean;
  values: { title: string; event_date: string };
} {
  return {
    id: readString(formData, "id").trim(),
    source_id: readString(formData, "source_id").trim(),
    title_auto: readString(formData, COPY_TITLE_AUTO_FIELD) === "1",
    values: {
      title: readString(formData, "title"),
      event_date: readString(formData, "event_date").trim(),
    },
  };
}
