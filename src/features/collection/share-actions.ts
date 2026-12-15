"use server";

import { qr_png } from "@/shared/qr/qr";
import { page_url, qr_target } from "./share";
import { get_shared_collection } from "./shared-collection";
import { COLLECTION_QR_UNAVAILABLE, type CollectionQrPngResult } from "./types";

/**
 * Koleksiyon sayfasının QR'ı, PNG (T-131 · US-8.2.3). Ziyaretçiye açıktır: yalnızca yayındaki
 * koleksiyonun herkese açık adresi kodlanır, istemciden adres alınmaz.
 */
export async function get_collection_qr_png(slug: string): Promise<CollectionQrPngResult> {
  if (typeof slug !== "string") return { ok: false, error: COLLECTION_QR_UNAVAILABLE };
  const collection = await get_shared_collection(slug);
  if (!collection.ok || !collection.data) return { ok: false, error: COLLECTION_QR_UNAVAILABLE };
  const png = await qr_png(qr_target(await page_url(collection.data.slug)));
  return { ok: true, png_base64: png.toString("base64") };
}
