"use server";

import { record_access } from "./access";
import { visit_channel } from "./access-channel";
import { is_uuid } from "./schemas";

/**
 * Ziyaretçinin sayım istekleri (T-132). Herkese açıktır; yetki istemez, sonuç döndürmez. Tarayıcıdan
 * gelen değerler burada doğrulanır, yayın kontrolü veritabanı fonksiyonundadır.
 */
export async function record_collection_visit(collection_id: unknown, via: unknown) {
  if (is_uuid(collection_id)) await record_access(collection_id, { channel: visit_channel(via) });
}

export async function record_collection_product_open(collection_id: unknown, product_id: unknown) {
  if (is_uuid(collection_id) && is_uuid(product_id))
    await record_access(collection_id, { product_id });
}
