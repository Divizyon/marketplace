"use server";

import { requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ProductStatus } from "@/shared/product-status";
import { canUploadImages, IMAGE_BUCKET, isSameGallerySet } from "./image-rules";
import { parseGalleryOrder } from "./image-schemas";
import { isUuid } from "./team-schemas";

/** Görsel yönetimi action'larının sonucu. Hata mesajı Türkçe ve kullanıcıya gösterilebilir. */
export type ImageActionResult = { ok: true } | { ok: false; error: string };

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const MESSAGES = {
  invalidRequest: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin.",
  notFound: "Ürün bulunamadı.",
  notEditable:
    "Bu üründe görseller şu an değiştirilemez. Görseller yalnızca Taslak ve Yayından Kaldırıldı ürünlerde düzenlenebilir.",
  conflict: "Görseller başka bir oturumda değişmiş. Sayfayı yenileyip tekrar deneyin.",
  deleteFailed: "Görsel şu an silinemedi. Lütfen tekrar deneyin.",
  failed: "İşlem şu an yapılamadı. Lütfen tekrar deneyin.",
  reorderFailed: "Galeri sırası şu an kaydedilemedi. Sayfayı yenileyip tekrar deneyin.",
} as const;

/**
 * Görseli siler (T-008 · AC-1.2.1-05). Kapak değiştirme de bununla yapılır: kapak silinir, yenisi
 * yüklenir.
 *
 *  1) kimlik biçimi → oturum (`requireUser`) → ürün ekibi üyeliği (`requireProductMember`)
 *  2) ürün durumu: yalnızca Taslak ve Yayından Kaldırıldı (yükleme ile aynı kural; Tech Lead, 5 Ara)
 *  3) önce `product_images` satırı, sonra Storage dosyası. Storage kuralı kayıtlı dosyanın
 *     silinmesine izin vermez (`can_delete_product_image`), sıra bu yüzden böyledir. Dosya
 *     silinemezse satır silinmiş kalır, hata kaydedilir: sahipsiz dosya temizliği açık konudur
 *     (AGENTS.md · Açık konular).
 *
 * Görsel zaten silinmişse (mükerrer tıklama, başka oturum) başarı döner: sonuç aynıdır.
 * Kalan galeri sıralarında boşluk olabilir; görüntüleme sıraya göre yapılır, sıra değiştirme
 * ardışık numaralar yazar. İşlem kaydı yazılmaz (yükleme ile aynı gerekçe, README · Görseller).
 */
export async function deleteProductImage(
  productId: string,
  imageId: string,
): Promise<ImageActionResult> {
  if (!isUuid(productId) || !isUuid(imageId)) return failure(MESSAGES.invalidRequest);
  await requireUser(`/products/${productId}`);
  await requireProductMember(productId);

  const supabase = await createClient();
  const editable = await checkEditable(supabase, productId);
  if (editable) return editable;

  const deleted = await supabase
    .schema("marketplace")
    .from("product_images")
    .delete()
    .eq("id", imageId)
    .eq("product_id", productId)
    .select("storage_key");
  if (deleted.error) {
    log("deleteProductImage · product_images", deleted.error.message);
    return failure(deleted.error.code === "42501" ? MESSAGES.notEditable : MESSAGES.deleteFailed);
  }
  // Satır yoksa görsel zaten silinmiştir (ya da RLS artık izin vermiyor; durum az önce denetlendi).
  const keys = deleted.data.map((r) => r.storage_key);
  if (keys.length === 0) return { ok: true };

  const removed = await supabase.storage.from(IMAGE_BUCKET).remove(keys);
  if (removed.error) log("deleteProductImage · storage.remove", removed.error.message);
  return { ok: true };
}

/**
 * Galeri sırasını kaydeder (T-008 · AC-1.2.1-05). `orderedIds`: galerideki görsellerin tamamı, yeni
 * sırayla. Sıralar 1'den ardışık yazılır (kapak her zaman 0).
 *
 *  1) kimlik ve dizi biçimi → oturum → ürün ekibi üyeliği → ürün durumu (silme ile aynı)
 *  2) mevcut galeri okunur; istenen dizi aynı küme değilse (eşzamanlı ekleme/silme) yazılmaz
 *  3) her satır güncellenir. Satır güncellenmezse kullanıcıya sayfayı yenilemesi söylenir.
 *
 * shortcut: güncellemeler tek işlemde (transaction) değil; ara hata sırayı karışık bırakabilir ama
 * görsel kaybolmaz, yeni sıra tekrar kaydedilebilir. Atomik sıra için veritabanı fonksiyonu
 * (`divizyon-veri`) gerekir.
 */
export async function reorderGallery(
  productId: string,
  orderedIds: unknown,
): Promise<ImageActionResult> {
  const order = parseGalleryOrder(orderedIds);
  if (!isUuid(productId) || !order) return failure(MESSAGES.invalidRequest);
  await requireUser(`/products/${productId}`);
  await requireProductMember(productId);

  const supabase = await createClient();
  const editable = await checkEditable(supabase, productId);
  if (editable) return editable;

  const current = await supabase
    .schema("marketplace")
    .from("product_images")
    .select("id")
    .eq("product_id", productId)
    .eq("kind", "gallery");
  if (current.error) {
    log("reorderGallery · product_images", current.error.message);
    return failure(MESSAGES.reorderFailed);
  }
  if (
    !isSameGallerySet(
      current.data.map((r) => r.id),
      order,
    )
  )
    return failure(MESSAGES.conflict);

  const results = await Promise.all(
    order.map((id, index) =>
      supabase
        .schema("marketplace")
        .from("product_images")
        .update({ position: index + 1 })
        .eq("id", id)
        .eq("product_id", productId)
        .eq("kind", "gallery")
        .select("id"),
    ),
  );
  const failed = results.find((r) => r.error || r.data.length === 0);
  if (failed) {
    if (failed.error) log("reorderGallery · update", failed.error.message);
    return failure(failed.error ? MESSAGES.reorderFailed : MESSAGES.conflict);
  }
  return { ok: true };
}

/** Ürün görselleri düzenlenebilir durumda mı? Değilse hata sonucu, düzenlenebilirse `null`. */
async function checkEditable(
  supabase: SupabaseClient,
  productId: string,
): Promise<ImageActionResult | null> {
  const product = await supabase
    .schema("marketplace")
    .from("products")
    .select("status")
    .eq("id", productId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (product.error) {
    log("products", product.error.message);
    return failure(MESSAGES.failed);
  }
  if (!product.data) return failure(MESSAGES.notFound);
  // status: check kısıtlı kolon, üretilen tipte string (docs/kararlar.md · B-16).
  if (!canUploadImages(product.data.status as ProductStatus)) return failure(MESSAGES.notEditable);
  return null;
}

function failure(error: string): ImageActionResult {
  return { ok: false, error };
}

function log(step: string, message: string) {
  console.error(`[product-submission] ${step}:`, message);
}
