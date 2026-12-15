"use server";

import { qr_png } from "@/shared/qr/qr";
import { share_card_response } from "./share-card";
import { page_url, qr_target } from "./share";
import { get_shared_collection } from "./shared-collection";
import {
  COLLECTION_CARD_UNAVAILABLE,
  COLLECTION_QR_UNAVAILABLE,
  type CollectionPngResult,
} from "./types";

/**
 * Koleksiyon sayfasının QR'ı, PNG (T-131 · US-8.2.3). Ziyaretçiye açıktır: yalnızca yayındaki
 * koleksiyonun herkese açık adresi kodlanır, istemciden adres alınmaz.
 */
export async function get_collection_qr_png(slug: string): Promise<CollectionPngResult> {
  if (typeof slug !== "string") return { ok: false, error: COLLECTION_QR_UNAVAILABLE };
  const collection = await get_shared_collection(slug);
  if (!collection.ok || !collection.data) return { ok: false, error: COLLECTION_QR_UNAVAILABLE };
  const png = await qr_png(qr_target(await page_url(collection.data.slug)));
  return { ok: true, png_base64: png.toString("base64") };
}

/**
 * Paylaşım kartı, 1200×630 PNG (AC-8.2.3-01). Ziyaretçiye açıktır; kart paylaşım önizlemesiyle
 * aynıdır ve yalnızca yayındaki koleksiyon için üretilir.
 */
export async function get_collection_share_card(slug: string): Promise<CollectionPngResult> {
  if (typeof slug !== "string") return { ok: false, error: COLLECTION_CARD_UNAVAILABLE };
  const response = await share_card_response(slug);
  if (!response.ok) return { ok: false, error: COLLECTION_CARD_UNAVAILABLE };
  const png = Buffer.from(await response.arrayBuffer());
  return { ok: true, png_base64: png.toString("base64") };
}
