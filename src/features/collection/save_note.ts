import { set_curator_note } from "./actions";
import { is_network_error } from "./network";
import {
  COLLECTION_NETWORK_ERROR,
  CURATOR_NOTE_FAILED,
  type CollectionProduct,
  type CollectionProductResult,
} from "./types";

/** Notu istemciden kaydeder; ağ hatası da sonuç olarak döner, yazılan metin ekranda kalır. */
export async function save_note(
  collection_id: string,
  product: CollectionProduct,
  note: string,
): Promise<CollectionProductResult> {
  try {
    return await set_curator_note(collection_id, product.id, note, product.curator_note);
  } catch (failure) {
    return {
      ok: false,
      error: is_network_error(failure) ? COLLECTION_NETWORK_ERROR : CURATOR_NOTE_FAILED,
    };
  }
}
