"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { find_selection_titles } from "./queries";
import {
  isTimestamp,
  isUuid,
  readSelectionForm,
  readSelectionUpdateForm,
  validateNote,
  validateSelection,
} from "./schemas";
import {
  INVALID_FORM_ERROR,
  SELECTION_SAVE_FAILED,
  SELECTION_STALE_ERROR,
  selectionPath,
  type CreateSelectionState,
  type SelectionProductActionResult,
  type UpdateSelectionState,
} from "./types";
import { finishSelectionUpdate, selectionErrorMessage, selectionFormError } from "./update-result";
import { hasSameTitle } from "./warnings";

async function marketplace() {
  return (await createClient()).schema("marketplace");
}

/**
 * Yeni etkinlik seçkisi (T-064 · AC-4.1.1). Sıra: oturum ve Program Ekibi yetkisi (lib/auth) →
 * sunucuda alan doğrulaması → `create_selection`. Her hata dönüşünde girilen değerler geri gönderilir
 * (AC-4.1.1-05). `p_id` formdaki seçki id'sidir; aynı id ile tekrar çağrı mevcut seçkiyi döner (çift
 * kayıt engeli). Başarıda seçkinin düzenleme ekranına yönlendirilir.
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

  const { title, description, event_date } = validation.data;
  const { data, error } = await (
    await marketplace()
  ).rpc("create_selection", {
    p_id: id,
    p_title: title,
    // Boş açıklama veritabanında `null` olarak saklanır (`nullif(btrim(...), '')`).
    p_description: description ?? "",
    p_event_date: event_date,
  });

  if (error) return selectionFormError("create_selection", error, values);
  const created = data?.[0];
  if (!created) return { values, error: SELECTION_SAVE_FAILED };

  revalidatePath("/review/selections");
  redirect(selectionPath(created.id));
}

/**
 * Seçkinin başlık, açıklama ve tarihini günceller (T-066 · AC-4.1.3-02, -05). Sıra createSelection
 * ile aynıdır: oturum ve Program Ekibi yetkisi (lib/auth) → form bilgisi → alan doğrulaması →
 * `update_selection`. Durum değiştirmez; yalnızca içerik.
 *
 * `p_updated_at` ekranın bildiği son sürümdür, formdan olduğu gibi gider. Fonksiyon arşivde, eski
 * sürümde ya da seçki yoksa `null` döner; sonuç `finishSelectionUpdate` ile ekran durumuna çevrilir.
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

  const { title, description, event_date } = validation.data;
  const { data, error } = await (
    await marketplace()
  ).rpc("update_selection", {
    p_id: id,
    p_updated_at: updated_at,
    p_title: title,
    p_description: description ?? "",
    p_event_date: event_date,
  });

  if (error) return selectionFormError("update_selection", error, values);
  return finishSelectionUpdate(id, data, values);
}

/**
 * Aynı başlıkta seçki var mı (AC-4.1.1-03 · uyarı, kaydı engellemez)? Ayrı bir veritabanı fonksiyonu
 * olmadığı için `list_selections` ile başlıkta kısmi eşleşenler (Arşiv dahil, en fazla 100) okunur,
 * tam eşleşme `hasSameTitle` ile uygulamada aranır. Kısmi eşleşme 100'ü aşarsa uyarı kaçabilir
 * (Tech Lead'e soruldu). Okunamazsa uyarı gösterilmez.
 */
export async function checkSameSelectionTitle(title: string): Promise<boolean> {
  if (!(await isProgramTeam())) return false;
  const titles = await find_selection_titles(title);
  return titles.ok ? hasSameTitle(title, titles.data) : false;
}

type ProductCall = (db: Awaited<ReturnType<typeof marketplace>>) => PromiseLike<{
  data: string | null;
  error: { code?: string; hint?: string | null; message?: string } | null;
}>;

/**
 * Ürün işlemlerinin ortak akışı (T-065, T-066): yetki → kimlik ve sürüm biçimi → RPC → sonuç.
 * `null` dönüş seçkinin yok, arşivde ya da başka biri tarafından değiştirilmiş olduğunu gösterir
 * (AC-4.1.3-05); başarıda dönen yeni `updated_at` ekranın sonraki çağrısında kullanılır.
 */
async function runProductAction(
  scope: string,
  selectionId: string,
  updatedAt: string,
  ids: readonly string[],
  call: ProductCall,
): Promise<SelectionProductActionResult> {
  if (!(await isProgramTeam())) return { ok: false, error: PROGRAM_TEAM_REQUIRED };
  if (!isUuid(selectionId) || !isTimestamp(updatedAt) || !ids.every(isUuid)) {
    return { ok: false, error: INVALID_FORM_ERROR };
  }

  const { data, error } = await call(await marketplace());
  if (error) return { ok: false, error: selectionErrorMessage(scope, error) };
  if (data === null) return { ok: false, stale: true, error: SELECTION_STALE_ERROR };

  revalidatePath(selectionPath(selectionId));
  return { ok: true, updated_at: data };
}

/** Seçkiye ürün ekler (AC-4.1.2-03). Yalnız Yayında ürün; aynı ürün ikinci kez eklenmez. */
export async function addSelectionProduct(
  selectionId: string,
  updatedAt: string,
  productId: string,
): Promise<SelectionProductActionResult> {
  return runProductAction("add_selection_product", selectionId, updatedAt, [productId], (db) =>
    db.rpc("add_selection_product", {
      p_selection_id: selectionId,
      p_updated_at: updatedAt,
      p_product_id: productId,
    }),
  );
}

/** Ürünü ve notunu seçkiden çıkarır; sıra veritabanında boşluksuz yeniden numaralanır (AC-4.1.3-02). */
export async function removeSelectionProduct(
  selectionId: string,
  updatedAt: string,
  productId: string,
): Promise<SelectionProductActionResult> {
  return runProductAction("remove_selection_product", selectionId, updatedAt, [productId], (db) =>
    db.rpc("remove_selection_product", {
      p_selection_id: selectionId,
      p_updated_at: updatedAt,
      p_product_id: productId,
    }),
  );
}

/** Yeni sıra: seçkideki ürünlerin tamamı, sırayla (AC-4.1.2-04 · `order_mismatch`). */
export async function reorderSelectionProducts(
  selectionId: string,
  updatedAt: string,
  productIds: readonly string[],
): Promise<SelectionProductActionResult> {
  if (productIds.length === 0) return { ok: false, error: INVALID_FORM_ERROR };
  return runProductAction("reorder_selection_products", selectionId, updatedAt, productIds, (db) =>
    db.rpc("reorder_selection_products", {
      p_selection_id: selectionId,
      p_updated_at: updatedAt,
      p_product_ids: [...productIds],
    }),
  );
}

/** Ürün notu (AC-4.1.2-05): düz metin, en fazla 500 karakter; boş not silinir. */
export async function setSelectionProductNote(
  selectionId: string,
  updatedAt: string,
  productId: string,
  note: string,
): Promise<SelectionProductActionResult> {
  const validation = validateNote(note);
  if (!validation.ok) return { ok: false, error: validation.error };
  return runProductAction("set_selection_product_note", selectionId, updatedAt, [productId], (db) =>
    db.rpc("set_selection_product_note", {
      p_selection_id: selectionId,
      p_updated_at: updatedAt,
      p_product_id: productId,
      p_note: validation.note ?? "",
    }),
  );
}
