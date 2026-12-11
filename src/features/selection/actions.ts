"use server";

import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import {
  isTimestamp,
  isUuid,
  readSelectionForm,
  readSelectionUpdateForm,
  validateSelection,
} from "./schemas";
import {
  INVALID_FORM_ERROR,
  SELECTION_STORAGE_PENDING,
  type CreateSelectionState,
  type UpdateSelectionState,
} from "./types";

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

/**
 * Seçkinin başlık, açıklama ve tarihini günceller (T-066 · AC-4.1.3-02, -05). Sıra createSelection
 * ile aynıdır: oturum ve Program Ekibi yetkisi (lib/auth) → form bilgisi → alan doğrulaması → kayıt.
 * Durum değiştirmez; yalnızca içerik.
 *
 * Kayıt adımı: `marketplace.update_selection(p_id, p_updated_at, p_title, p_description, p_event_date)`.
 * `p_updated_at` ekranın yüklediği sürümdür, formdan olduğu gibi gider. Fonksiyon arşivde, eski sürümde
 * ya da seçki yoksa `null` döner; sonuç `finishSelectionUpdate` (update-result.ts) ile ekran durumuna
 * çevrilir: `null` → "başka biri değiştirdi" (AC-4.1.3-05), başarı → sayfa önbelleği geçersiz kılınır
 * (AC-4.1.3-04). Fonksiyon divizyon-veri #220'de; migration dev'e uygulanıp tipler üretilene kadar çağrı
 * yazılmaz (tipler elle yazılmaz).
 */
export async function updateSelection(
  _prev: UpdateSelectionState,
  formData: FormData,
): Promise<UpdateSelectionState> {
  const { id, updated_at, values } = readSelectionUpdateForm(formData);

  if (!(await isProgramTeam())) return { values, error: PROGRAM_TEAM_REQUIRED };

  // Sürüm bilgisi olmadan koşullu kayıt yapılamaz; eski ekranın üstüne yazmamak için reddedilir.
  if (!isUuid(id) || !isTimestamp(updated_at)) return { values, error: INVALID_FORM_ERROR };

  const validation = validateSelection(values);
  if (!validation.ok) return { values, fieldErrors: validation.fieldErrors };

  return { values, error: SELECTION_STORAGE_PENDING };
}
