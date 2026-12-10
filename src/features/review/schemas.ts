import type { FormState } from "@/shared/result";

export const MIN_UNPUBLISH_REASON_LENGTH = 20;
export const UNPUBLISH_REASON_ERROR = "Gerekçe en az 20 karakter olmalı.";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const TIMESTAMPTZ = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:?\d{2})$/;

const INVALID_REQUEST: FormState = { error: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin." };

type ProductVersionInput =
  { ok: true; data: { product_id: string; updated_at: string } } | { ok: false; state: FormState };

/** Durum geçişlerinin ortak girdisi: ürün id'si ve beklenen sürüm. */
export function parse_product_version(
  product_id: unknown,
  updated_at: unknown,
): ProductVersionInput {
  if (
    typeof product_id !== "string" ||
    !UUID.test(product_id) ||
    typeof updated_at !== "string" ||
    !TIMESTAMPTZ.test(updated_at) ||
    Number.isNaN(Date.parse(updated_at))
  ) {
    return { ok: false, state: INVALID_REQUEST };
  }
  // updated_at veritabanından geldiği gibi iletilir, mikro saniyeler korunur.
  return { ok: true, data: { product_id, updated_at } };
}

type UnpublishInput =
  | { ok: true; data: { product_id: string; updated_at: string; reason: string } }
  | { ok: false; state: FormState };

export function read_unpublish_reason(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  // PostgreSQL char_length ile aynı şekilde Unicode karakterlerini say.
  return { text, length: [...text].length };
}

export function parse_unpublish_input(
  product_id: unknown,
  updated_at: unknown,
  reason: unknown,
): UnpublishInput {
  const version = parse_product_version(product_id, updated_at);
  if (!version.ok) return version;

  const { text, length } = read_unpublish_reason(reason);
  if (length < MIN_UNPUBLISH_REASON_LENGTH) {
    return { ok: false, state: { fieldErrors: { reason: UNPUBLISH_REASON_ERROR } } };
  }

  return { ok: true, data: { ...version.data, reason: text } };
}
