"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { qr_png } from "@/shared/qr/qr";
import { find_selection_titles, qr_link_url } from "./queries";
import {
  isTimestamp,
  isUuid,
  readSelectionCopyForm,
  readSelectionForm,
  readSelectionUpdateForm,
  validateNote,
  validateSelection,
} from "./schemas";
import {
  COPY_SKIPPED_PARAM,
  INVALID_FORM_ERROR,
  SAME_TITLE_PARAM,
  SELECTION_ARCHIVE_REQUIRES_CLOSE,
  SELECTION_NOT_FOUND,
  SELECTION_SAVE_FAILED,
  SELECTION_QR_UNAVAILABLE,
  SELECTION_STALE_ERROR,
  selectionPath,
  type CopySelectionState,
  type CreateSelectionState,
  type SelectionProductActionResult,
  type SelectionQrPngResult,
  type SelectionStatusActionResult,
  type UpdateSelectionState,
} from "./types";
import { finishSelectionUpdate, selectionErrorMessage, selectionFormError } from "./update-result";
import { get_short_link_for_selection } from "./short-link";
import { hasSameTitle } from "./warnings";

async function marketplace() {
  return (await createClient()).schema("marketplace");
}

/**
 * Yeni etkinlik seçkisi (T-064 · AC-4.1.1). Sıra: oturum ve Program Ekibi yetkisi (lib/auth) →
 * sunucuda alan doğrulaması → `create_selection`. Her hata dönüşünde girilen değerler geri gönderilir
 * (AC-4.1.1-05). `p_id` formdaki seçki id'sidir; aynı id ile tekrar çağrı mevcut seçkiyi döner (çift
 * kayıt engeli). Başarıda seçkinin düzenleme ekranına yönlendirilir.
 *
 * Aynı başlık (AC-4.1.1-03 · TS-F4.1-005) kayıttan önce sunucuda da aranır: başka bir seçkide aynı
 * başlık varsa yönlendirme `?same_title=1` taşır, uyarı düzenleme ekranında gösterilir. Ekrandaki kontrol
 * kayıt ve yönlendirmeden önce bitmese de uyarı kaçmaz. Kayıt engellenmez; kontrol hata verirse kayıt
 * yine yapılır, yalnızca uyarı çıkmaz.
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
  const sameTitle = await sameTitleExists(title, id);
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
  redirect(`${selectionPath(created.id)}${sameTitle ? `?${SAME_TITLE_PARAM}=1` : ""}`);
}

/**
 * Başka bir seçkide aynı başlık var mı? `exceptId` kendisi sayılmaz (aynı id ile tekrar gönderim).
 * Uyarı kaydı engellemediği için okuma hatası `false` sayılır ve sunucu loguna yazılır.
 */
async function sameTitleExists(title: string, exceptId?: string): Promise<boolean> {
  try {
    const found = await find_selection_titles(title);
    if (!found.ok) return false;
    const others = found.data
      .filter((row) => exceptId === undefined || row.id !== exceptId)
      .map((row) => row.title);
    return hasSameTitle(title, others);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[selection] aynı başlık kontrolü:", error);
    return false;
  }
}

/**
 * Seçkiyi yeni başlık ve tarihle Taslak olarak kopyalar (T-070 · AC-4.1.7-01…03). Sıra createSelection
 * ile aynıdır: oturum ve Program Ekibi yetkisi (lib/auth) → kimlikler → başlık ve tarih doğrulaması →
 * `copy_selection`. Kaynak her durumda (Arşiv dahil) kabul edilir; yalnız Yayında ürünler sıraları ve
 * notlarıyla gelir, istatistik ve bağlantı kopyalanmaz, kopyaya yeni kısa kod veritabanında üretilir.
 * `p_id` formda bir kez üretilen id'dir; aynı id ile tekrar çağrı yeni kopya açmaz (çift kayıt engeli).
 * Başarıda kopyanın detayına yönlendirilir; alınmayan ürün varsa sayısı adreste taşınır (AC-4.1.7-02).
 */
export async function copySelection(
  _prev: CopySelectionState,
  formData: FormData,
): Promise<CopySelectionState> {
  const { id, source_id, values } = readSelectionCopyForm(formData);

  if (!(await isProgramTeam())) return { values, error: PROGRAM_TEAM_REQUIRED };
  if (!isUuid(id) || !isUuid(source_id)) return { values, error: INVALID_FORM_ERROR };

  // Açıklama formda yoktur; kaynağınki veritabanında kopyalanır. Doğrulama yalnız başlık ve tarihe bakar.
  const validation = validateSelection({ ...values, description: "" });
  if (!validation.ok) {
    const { title, event_date } = validation.fieldErrors;
    return { values, fieldErrors: { title, event_date } };
  }

  const { title, event_date } = validation.data;
  const { data, error } = await (
    await marketplace()
  ).rpc("copy_selection", {
    p_id: id,
    p_source_id: source_id,
    p_title: title,
    p_event_date: event_date,
  });

  if (error) {
    const failed = selectionFormError("copy_selection", error, { ...values, description: "" });
    const fieldErrors = failed.fieldErrors
      ? { title: failed.fieldErrors.title, event_date: failed.fieldErrors.event_date }
      : undefined;
    return fieldErrors?.title || fieldErrors?.event_date
      ? { values, fieldErrors }
      : { values, error: failed.error ?? SELECTION_SAVE_FAILED };
  }
  const copied = data?.[0];
  if (!copied) return { values, error: SELECTION_NOT_FOUND };

  revalidatePath("/review/selections");
  const skipped = copied.skipped_count > 0 ? `?${COPY_SKIPPED_PARAM}=${copied.skipped_count}` : "";
  redirect(`${selectionPath(copied.id)}${skipped}`);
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
  return sameTitleExists(title);
}

type Marketplace = Awaited<ReturnType<typeof marketplace>>;

type ProductCall = (db: Marketplace) => PromiseLike<{
  data: string | null;
  error: { code?: string; hint?: string | null; message?: string } | null;
}>;

/** RPC'den önce çalışan sunucu kontrolü: hata metni dönerse RPC çağrılmaz (T-069 · AC-4.1.6-01). */
type ProductGuard = (db: Marketplace) => Promise<string | null>;

/**
 * Ürün ve durum işlemlerinin ortak akışı (T-065, T-066, T-068, T-069): yetki → kimlik ve sürüm biçimi →
 * varsa sunucu kontrolü (`guard`) → RPC → sonuç.
 * `null` dönüş seçkinin yok, arşivde ya da başka biri tarafından değiştirilmiş olduğunu gösterir
 * (AC-4.1.3-05); başarıda dönen yeni `updated_at` ekranın sonraki çağrısında kullanılır.
 */
async function runProductAction(
  scope: string,
  selectionId: string,
  updatedAt: string,
  ids: readonly string[],
  call: ProductCall,
  guard?: ProductGuard,
): Promise<SelectionProductActionResult> {
  if (!(await isProgramTeam())) return { ok: false, error: PROGRAM_TEAM_REQUIRED };
  if (!isUuid(selectionId) || !isTimestamp(updatedAt) || !ids.every(isUuid)) {
    return { ok: false, error: INVALID_FORM_ERROR };
  }

  const db = await marketplace();
  const refused = guard ? await guard(db) : null;
  if (refused) return { ok: false, error: refused };

  const { data, error } = await call(db);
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

/**
 * Seçkiyi yayımlar (T-068 · AC-4.1.5-01, -04): Taslak ya da Kapalı → Yayında. Geçiş ve işlem kaydı
 * veritabanında yapılır (AC-4.1.5-05); ürünsüz seçki `23514` / `no_products` ile reddedilir.
 * `null` dönüş: seçki yok, durumu uygun değil ya da başka biri değiştirmiş (AC-4.1.3-05 kalıbı).
 * Yayında olmayan ürünler için uyarı ekrandadır, yayımlamayı engellemez.
 */
export async function publishSelection(
  selectionId: string,
  updatedAt: string,
): Promise<SelectionStatusActionResult> {
  const result = await runProductAction("publish_selection", selectionId, updatedAt, [], (db) =>
    db.rpc("publish_selection", { p_id: selectionId, p_updated_at: updatedAt }),
  );
  if (result.ok) revalidatePath("/review/selections");
  return result;
}

/**
 * Seçkiyi kapatır (T-068 · AC-4.1.5-04): Yayında → Kapalı. Kısa kod `public_selections`'tan
 * düştüğü için bağlantılar anında kapanır; süren sunum aynı işlemde biter (divizyon-veri #221).
 */
export async function closeSelection(
  selectionId: string,
  updatedAt: string,
): Promise<SelectionStatusActionResult> {
  const result = await runProductAction("close_selection", selectionId, updatedAt, [], (db) =>
    db.rpc("close_selection", { p_id: selectionId, p_updated_at: updatedAt }),
  );
  if (result.ok) revalidatePath("/review/selections");
  return result;
}

/**
 * Seçkiyi arşive kaldırır (T-069 · AC-4.1.6-01, -03): Taslak ya da Kapalı → Arşiv. Hiçbir şey silinmez;
 * `archive_selection` önceki durumu saklar ve işlem geçmişine yazar. Veritabanı Yayında seçkiyi de
 * kabul eder, ama AC-4.1.6-01 önce kapatılmasını ister: durum burada okunur, Yayında ise RPC
 * çağrılmadan reddedilir. Okuma ile RPC arasında yayımlanma yarışı ihmal edilmiştir (kalıcı çözüm
 * veritabanı fonksiyonunda). `null` dönüş: seçki yok, durumu uygun değil ya da başka biri değiştirmiş.
 */
export async function archiveSelection(
  selectionId: string,
  updatedAt: string,
): Promise<SelectionStatusActionResult> {
  const result = await runProductAction(
    "archive_selection",
    selectionId,
    updatedAt,
    [],
    (db) => db.rpc("archive_selection", { p_id: selectionId, p_updated_at: updatedAt }),
    async (db) => {
      const { data, error } = await db.rpc("get_selection", { p_id: selectionId });
      if (error) return selectionErrorMessage("get_selection", error);
      return data?.[0]?.status === "published" ? SELECTION_ARCHIVE_REQUIRES_CLOSE : null;
    },
  );
  if (result.ok) revalidatePath("/review/selections");
  return result;
}

/**
 * Arşivdeki seçkiyi önceki durumuna (Taslak, Yayında ya da Kapalı) geri getirir (T-069 · AC-4.1.6-03).
 * Ürün, sıra, not ve istatistiklere dokunulmaz; işlem geçmişini `unarchive_selection` yazar.
 */
export async function unarchiveSelection(
  selectionId: string,
  updatedAt: string,
): Promise<SelectionStatusActionResult> {
  const result = await runProductAction("unarchive_selection", selectionId, updatedAt, [], (db) =>
    db.rpc("unarchive_selection", { p_id: selectionId, p_updated_at: updatedAt }),
  );
  if (result.ok) revalidatePath("/review/selections");
  return result;
}

/**
 * Yayında seçkinin QR kodu, baskı için PNG (T-068 · AC-4.1.5-02). PNG sunucuda `qr_png` ile üretilir;
 * QR `?via=qr` taşır. Kısa kod yalnızca Yayında seçkide okunur; değilse PNG üretilmez.
 */
export async function getSelectionQrPng(selectionId: string): Promise<SelectionQrPngResult> {
  if (!(await isProgramTeam())) return { ok: false, error: PROGRAM_TEAM_REQUIRED };
  if (!isUuid(selectionId)) return { ok: false, error: INVALID_FORM_ERROR };

  const link = await get_short_link_for_selection(selectionId);
  if (!link) return { ok: false, error: SELECTION_QR_UNAVAILABLE };
  const png = await qr_png(qr_link_url(link.url));
  return { ok: true, code: link.code, png_base64: png.toString("base64") };
}
