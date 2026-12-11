"use server";

import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { isUuid, readSelectionForm, validateSelection } from "./schemas";
import { INVALID_FORM_ERROR, SELECTION_STORAGE_PENDING, type CreateSelectionState } from "./types";

/**
 * Yeni etkinlik seçkisi (T-064 · AC-4.1.1). Sıra: oturum ve Program Ekibi yetkisi (lib/auth) →
 * sunucuda alan doğrulaması → kayıt. Her hata dönüşünde girilen değerler geri gönderilir (AC-4.1.1-05).
 *
 * Kayıt adımı (B): `marketplace.create_selection(p_title, p_description, p_event_date, p_id)` çağrılır,
 * `p_id` formdaki seçki id'sidir; aynı id ile tekrar çağrı mevcut seçkiyi döner (çift kayıt engeli).
 * Başarıda `/review/selections/<id>` düzenleme ekranına yönlendirilir. Fonksiyon #220 ile açıldı;
 * migration dev'e uygulanıp `npm run db:types` çalışana kadar çağrı yazılmaz (tipler elle yazılmaz).
 */
export async function createSelection(
  _prev: CreateSelectionState,
  formData: FormData,
): Promise<CreateSelectionState> {
  const { id, values } = readSelectionForm(formData);

  // AC-4.1.1-01: oturum yoksa /login'e yönlendirilir; Program Ekibi değilse kayıt denenmez.
  if (!(await isProgramTeam())) return { values, error: PROGRAM_TEAM_REQUIRED };

  if (!isUuid(id)) return { values, error: INVALID_FORM_ERROR };

  // AC-4.1.1-04: ekran kontrolü atlansa da geçersiz kayıt sunucuda durur.
  const validation = validateSelection(values);
  if (!validation.ok) return { values, fieldErrors: validation.fieldErrors };

  return { values, error: SELECTION_STORAGE_PENDING };
}
