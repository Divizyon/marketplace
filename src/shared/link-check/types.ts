/**
 * Bağlantı erişilebilirlik kontrolü tipleri (docs/kararlar.md · B-15). Ürün ekibi (kayıt, gönderim)
 * ve Program Ekibi (yayın onayı) aynı kontrolü kullanır.
 */

/** Erişilebilirlik kontrolü yapılan türler (B-15); gönderim ve yayın için en az birinde çalışan bağlantı gerekir. */
export const CHECKED_LINK_TYPES = ["live_demo", "app_store", "play_store"] as const;

export type CheckedLinkType = (typeof CHECKED_LINK_TYPES)[number];

/** B-15: yalnızca `ok` ya da `failed`; boş (`null`) "kontrol edilmedi" demektir. */
export type LinkCheckStatus = "ok" | "failed";
