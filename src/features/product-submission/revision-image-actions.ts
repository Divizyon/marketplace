"use server";

import { isRevisionStorageKey } from "@/shared/revision/revision-image-schema";
import { requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { RevisionImage } from "@/shared/revision/revision-fields";
import { toRevisionImageViews } from "./image-queries";
import type { ProductImageView } from "./image-types";
import {
  parseRevisionGalleryOrder,
  removeRevisionImage,
  reorderRevisionGallery,
} from "./revision-images";
import {
  loadRevisionImageContext,
  saveRevisionImageList,
  type SavedRevisionInfo,
} from "./revision-image-save";
import { isUuid } from "./team-schemas";

/**
 * Yayındaki üründe görsel önerisini düzenleyen action'lar (T-008 · AC-1.2.1-07). Değişiklik canlı
 * `product_images`'a değil taslak revizyonun `changes.images` listesine yazılır; vitrin onaya kadar
 * yayındaki görselleri gösterir. Yükleme route handler'dadır (image-upload.ts).
 *
 * Başarıda yeni revizyon sürümü ve güncel liste döner: ekran sürümü bir sonraki kayda (form ya da
 * görsel) taşır. Çakışmada sürüm dönmez; başka sekmenin kaydını ezmemek için kullanıcı sayfayı yeniler.
 *
 * Kaldırılan dosya Storage'dan silinmez: canlı listede değilse silinebilir (sözleşme · Dosya yaşam
 * döngüsü), ama bu PR'da silme Tech Lead'in cevabını bekliyor (Soru 4). Sahipsiz dosya temizliği
 * açık konudur (AGENTS.md · Açık konular).
 */
export type RevisionImageActionResult =
  | { ok: true; revision: SavedRevisionInfo; images: ProductImageView[] }
  | { ok: false; error: string };

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const MESSAGES = {
  invalidRequest: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin.",
  orderConflict: "Galeri başka bir oturumda değişmiş. Sayfayı yenileyip sırayı yeniden düzenleyin.",
} as const;

const VERSION = /^\d{4}-\d{2}-\d{2}T/;

/** Görseli öneriden çıkarır (kapak da bununla değiştirilir: çıkarılır, yenisi yüklenir). */
export async function removeRevisionImageAction(
  productId: string,
  revisionUpdatedAt: string | null,
  storageKey: string,
): Promise<RevisionImageActionResult> {
  if (!isUuid(productId) || !isVersion(revisionUpdatedAt)) return failure(MESSAGES.invalidRequest);
  if (!isRevisionStorageKey(storageKey, productId)) return failure(MESSAGES.invalidRequest);
  return update(productId, revisionUpdatedAt, (images) => removeRevisionImage(images, storageKey));
}

/** Galeri sırasını öneriye yazar. `orderedKeys`: galerideki bütün dosyalar, yeni sırayla. */
export async function reorderRevisionGalleryAction(
  productId: string,
  revisionUpdatedAt: string | null,
  orderedKeys: unknown,
): Promise<RevisionImageActionResult> {
  if (!isUuid(productId) || !isVersion(revisionUpdatedAt)) return failure(MESSAGES.invalidRequest);
  const order = parseRevisionGalleryOrder(orderedKeys, productId);
  if (!order) return failure(MESSAGES.invalidRequest);
  return update(productId, revisionUpdatedAt, (images) => reorderRevisionGallery(images, order), {
    nullMeans: MESSAGES.orderConflict,
  });
}

/**
 *  1) oturum (`requireUser`) → ürün ekibi üyeliği (`requireProductMember`)
 *  2) ürün yayında, revizyon incelemede değil, istemcinin bildiği sürüm güncel
 *  3) güncel listeye düzenleme uygulanır; tam liste `save_product_revision` ile kaydedilir
 *  4) imzalı URL'ler yetki kontrolünden sonra üretilir
 */
async function update(
  productId: string,
  revisionUpdatedAt: string | null,
  edit: (images: RevisionImage[]) => RevisionImage[] | null,
  { nullMeans = MESSAGES.invalidRequest }: { nullMeans?: string } = {},
): Promise<RevisionImageActionResult> {
  await requireUser(`/products/${productId}`);
  await requireProductMember(productId);

  const context = await loadRevisionImageContext(productId, revisionUpdatedAt);
  if (!context.ok) return failure(context.error);
  const proposed = edit(context.data.images);
  if (!proposed) return failure(nullMeans);

  const supabase = await createClient();
  const saved = await saveRevisionImageList(supabase, context.data, proposed);
  if (!saved.ok) return failure(saved.error);
  return {
    ok: true,
    revision: saved.revision,
    images: await toRevisionImageViews(supabase, proposed),
  };
}

function isVersion(value: string | null): boolean {
  return (
    value === null ||
    (typeof value === "string" && VERSION.test(value) && !Number.isNaN(Date.parse(value)))
  );
}

function failure(error: string): RevisionImageActionResult {
  return { ok: false, error };
}
