/**
 * Ürün bağlantıları ve tanıtım videosu (T-009 · US-1.2.2).
 *
 * Bağlantı türü kodları AGENTS.md · Alan sözlüğü'ndendir; Türkçe etiketler `marketplace.link_types`
 * tablosundan okunur. Erişilebilirlik kontrolü yalnızca Canlı Demo ve mağaza bağlantılarında yapılır
 * (docs/kararlar.md · B-15). `LINK_TYPES` ve `LinkType` `@/shared/product-rules/links`'tedir (T-058);
 * buradan da dışa açılır, importlar değişmez.
 */
import type { CheckedLinkType, LinkCheckStatus } from "@/shared/link-check/types";
import type { LinkType } from "@/shared/product-rules/links";

export { LINK_TYPES, type LinkType } from "@/shared/product-rules/links";

/** Kontrol tipleri `@/shared/link-check/types`'tadır (yayın onayı da kullanır); buradan da dışa açılır. */
export {
  CHECKED_LINK_TYPES,
  type CheckedLinkType,
  type LinkCheckStatus,
} from "@/shared/link-check/types";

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
  /** Normalize edilmiş YouTube, Loom ya da Vimeo adresi; yoksa `null` (AC-1.2.2-04). */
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

/**
 * Yayındaki üründe "Bağlantıları kaydet" sonucu (T-009 · AC-1.2.2-06): değişiklik taslak revizyona
 * yazılır. Başarıda revizyonun yeni sürümü, önerilen bağlantılar ve revizyonda en az bir değişiklik
 * olup olmadığı döner.
 */
export type SaveLinksRevisionState = {
  success?: boolean;
  error?: string;
  fieldErrors?: LinkFieldErrors;
  revision_updated_at?: string;
  links?: ProductLink[];
  hasChanges?: boolean;
};
