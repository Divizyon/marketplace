import "server-only";
import { revalidatePath } from "next/cache";
import {
  SELECTION_HINT_MESSAGES,
  SELECTION_NO_ACCESS,
  SELECTION_SAVE_FAILED,
  SELECTION_STALE_ERROR,
  selectionPath,
  type SelectionFieldErrors,
  type SelectionFormValues,
  type SelectionHint,
  type UpdateSelectionState,
} from "./types";

/** Supabase RPC hatasının kullandığımız alanları (`PostgrestError` ile uyumlu). */
export type SelectionRpcError = { code?: string; hint?: string | null; message?: string };

const HANDLED_CODES = new Set(["22023", "23514", "23505"]);

function knownHint(error: SelectionRpcError): SelectionHint | null {
  if (!error.code || !HANDLED_CODES.has(error.code) || !error.hint) return null;
  return Object.hasOwn(SELECTION_HINT_MESSAGES, error.hint) ? (error.hint as SelectionHint) : null;
}

/**
 * RPC hatasını kullanıcı metnine çevirir (divizyon-veri · docs/marketplace/secki.md · Hata sözleşmesi):
 * `42501` yetki ya da oturum; `22023`, `23514`, `23505` hint'e göre; diğerleri loglanır, genel metin döner.
 */
export function selectionErrorMessage(scope: string, error: SelectionRpcError): string {
  if (error.code === "42501") return SELECTION_NO_ACCESS;
  const hint = knownHint(error);
  if (hint) return SELECTION_HINT_MESSAGES[hint];
  console.error(`[selection] ${scope}:`, error.code, error.message);
  return SELECTION_SAVE_FAILED;
}

const FIELD_HINTS: Partial<Record<SelectionHint, keyof SelectionFieldErrors>> = {
  title_length: "title",
  description_length: "description",
  event_date_required: "event_date",
  duplicate_title: "title",
};

/**
 * Oluşturma ve düzenleme formunun hata durumu: alan hint'i ilgili alanın altında, diğerleri formun
 * üstünde gösterilir. Girilen değerler her durumda korunur (AC-4.1.1-05).
 */
export function selectionFormError(
  scope: string,
  error: SelectionRpcError,
  values: SelectionFormValues,
): { values: SelectionFormValues; error?: string; fieldErrors?: SelectionFieldErrors } {
  const hint = knownHint(error);
  const field = hint ? FIELD_HINTS[hint] : undefined;
  if (hint && field) return { values, fieldErrors: { [field]: SELECTION_HINT_MESSAGES[hint] } };
  return { values, error: selectionErrorMessage(scope, error) };
}

/**
 * `update_selection` sonucunu ekran durumuna çevirir (T-066).
 * - `null`: seçki yok, arşivde ya da ekranın yüklediği `updated_at` artık güncel değil. Üstüne
 *   yazılmadı; kullanıcıdan güncel hali yüklemesi istenir, girdiği değerler korunur (AC-4.1.3-05).
 * - Yeni sürüm: seçki sayfasının önbelleği hemen geçersiz kılınır, sonraki okuma güncel veriyi alır
 *   (AC-4.1.3-04). İzleyici sayfası (T-077) eklenince onun yolu da burada geçersiz kılınır; canlı yansıma
 *   (Realtime vb.) bu task'ın kapsamında değildir.
 */
export function finishSelectionUpdate(
  id: string,
  version: string | null,
  values: SelectionFormValues,
): UpdateSelectionState {
  if (version === null) return { values, stale: true, error: SELECTION_STALE_ERROR };
  revalidatePath(selectionPath(id));
  return { values, success: true, updated_at: version };
}
