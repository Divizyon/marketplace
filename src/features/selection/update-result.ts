import "server-only";
import { revalidatePath } from "next/cache";
import {
  SELECTION_STALE_ERROR,
  selectionPath,
  type SelectionFormValues,
  type UpdateSelectionState,
} from "./types";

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
