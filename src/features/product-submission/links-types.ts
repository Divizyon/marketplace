/**
 * Ürün bağlantıları ve tanıtım videosu (T-009 · US-1.2.2).
 *
 * Bağlantı türü kodları AGENTS.md · Alan sözlüğü'ndendir; Türkçe etiketler `marketplace.link_types`
 * tablosundan okunur. Erişilebilirlik kontrolü yalnızca Canlı Demo ve mağaza bağlantılarında yapılır
 * (docs/kararlar.md · B-15). `LINK_TYPES` ve `LinkType` `@/shared/product-rules/links`'tedir (T-058);
 * buradan da dışa açılır, importlar değişmez.
 */
import type { LinkType } from "@/shared/product-rules/links";

export { LINK_TYPES, type LinkType } from "@/shared/product-rules/links";

/** Erişilebilirlik kontrolü yapılan türler (B-15); gönderim için en az birinde çalışan bağlantı gerekir (AC-1.2.2-01). */
export const CHECKED_LINK_TYPES = ["live_demo", "app_store", "play_store"] as const;

export type CheckedLinkType = (typeof CHECKED_LINK_TYPES)[number];

/** B-15: yalnızca `ok` ya da `failed`; boş (`null`) "kontrol edilmedi" demektir. */
export type LinkCheckStatus = "ok" | "failed";

/** Kaydedilmiş bağlantı (`marketplace.product_links` satırı). */
export type ProductLink = {
  link_type: LinkType;
  title: string;
  url: string;
  check_status: LinkCheckStatus | null;
  checked_at: string | null;
};

/** Doğrulanmış, kaydedilecek bağlantı. */
export type ProductLinkInput = Pick<ProductLink, "link_type" | "title" | "url">;

/** Bağlantı ekranının doğrulanmış verisi: her türden en fazla 1 bağlantı ve isteğe bağlı video. */
export type ProductLinksDraft = {
  links: ProductLinkInput[];
  /** Normalize edilmiş YouTube ya da Loom adresi; yoksa `null` (AC-1.2.2-04). */
  video_url: string | null;
};

export type LinkTypeOption = { value: LinkType; label: string };

/** Alan hatası anahtarları: form alan adlarıyla aynıdır (`link.live_demo.url` gibi). */
export type LinkFieldName = `link.${LinkType}.title` | `link.${LinkType}.url` | "video_url";

export type LinkFieldErrors = Partial<Record<LinkFieldName, string>>;

/** Bağlantı ekranının açılış verisi. `updated_at` koşullu kaydın sürümüdür. */
export type ProductLinksForEdit = {
  product: { id: string; updated_at: string; video_url: string | null };
  links: ProductLink[];
};

/** "Bağlantıları kaydet" sonucu. Başarıda yeni sürüm ve kaydedilmiş bağlantılar döner. */
export type SaveLinksState = {
  success?: boolean;
  error?: string;
  fieldErrors?: LinkFieldErrors;
  updated_at?: string;
  links?: ProductLink[];
};

/** Tek bağlantının kontrol sonucu. */
export type LinkCheckResult = {
  link_type: CheckedLinkType;
  check_status: LinkCheckStatus;
  checked_at: string;
};
