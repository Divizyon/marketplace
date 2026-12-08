import { REVISION_FIELDS, type RevisionField } from "@/shared/revision/revision-fields";
import { DECISION_FIELDS, DECISION_MESSAGES, type DecisionState } from "./types";

/** Ret gerekçesi alt sınırı (T-021; SQL: `char_length(btrim(p_reason)) < 20` → 22023). */
export const MIN_REJECTION_REASON_LENGTH = 20;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Sürüm metni: SQL `assert_approval_link_proof` içindeki `v_version_pattern` ile aynı desen.
 * Metin veritabanından geldiği gibi iletilir; `Date`'e çevrilmez (mikrosaniye korunur).
 */
const VERSION = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

export function is_uuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function is_version_text(value: unknown): value is string {
  return typeof value === "string" && VERSION.test(value) && !Number.isNaN(Date.parse(value));
}

type Parsed<T> = { ok: true; data: T } | { ok: false; state: DecisionState };

const invalid_request = (): Parsed<never> => ({
  ok: false,
  state: { error: DECISION_MESSAGES.invalidRequest },
});

export type ApprovalInput = { id: string; updated_at: string; partner_approved: boolean };

/** Onay girdisi: kimlik (ürün ya da revizyon), beklenen sürüm metni, partner onay kutusu. */
export function parse_approval_input(
  id: unknown,
  updated_at: unknown,
  partner_approved: unknown,
): Parsed<ApprovalInput> {
  if (!is_uuid(id) || !is_version_text(updated_at)) return invalid_request();
  return { ok: true, data: { id, updated_at, partner_approved: partner_approved === true } };
}

/** Gerekçe: kırpılmış düz metin; uzunluk PostgreSQL `char_length` gibi Unicode karakteriyle sayılır. */
export function read_rejection_reason(value: unknown): { text: string; length: number } {
  const text = typeof value === "string" ? value.trim() : "";
  return { text, length: [...text].length };
}

/**
 * İşaretli alanlar: isteğe bağlı; yalnızca REVISION_FIELDS (shared/revision) üyeleri.
 * Tekrarlar atılır, sıra REVISION_FIELDS sırasıdır. Boş ya da verilmemişse `null`.
 * Geçersiz bir değer varsa `undefined` döner (istek reddedilir; sessizce atılmaz).
 */
export function read_rejected_fields(value: unknown): RevisionField[] | null | undefined {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) return undefined;
  const allowed = new Set<string>(REVISION_FIELDS);
  if (!value.every((field) => typeof field === "string" && allowed.has(field))) return undefined;
  const picked = new Set<string>(value);
  const fields = REVISION_FIELDS.filter((field) => picked.has(field));
  return fields.length > 0 ? fields : null;
}

export type RejectionInput = {
  id: string;
  updated_at: string;
  reason: string;
  rejected_fields: RevisionField[] | null;
};

/** Ret girdisi: kimlik, beklenen sürüm metni, gerekçe (≥ 20 karakter, kırpılmış), işaretli alanlar. */
export function parse_rejection_input(
  id: unknown,
  updated_at: unknown,
  reason: unknown,
  rejected_fields: unknown,
): Parsed<RejectionInput> {
  if (!is_uuid(id) || !is_version_text(updated_at)) return invalid_request();

  const fieldErrors: Record<string, string> = {};
  const { text, length } = read_rejection_reason(reason);
  if (length < MIN_REJECTION_REASON_LENGTH) {
    fieldErrors[DECISION_FIELDS.reason] = DECISION_MESSAGES.reasonTooShort;
  }
  const fields = read_rejected_fields(rejected_fields);
  if (fields === undefined) {
    fieldErrors[DECISION_FIELDS.rejectedFields] = DECISION_MESSAGES.rejectedFieldsInvalid;
  }
  if (Object.keys(fieldErrors).length > 0 || fields === undefined) {
    return { ok: false, state: { fieldErrors } };
  }
  return { ok: true, data: { id, updated_at, reason: text, rejected_fields: fields } };
}
