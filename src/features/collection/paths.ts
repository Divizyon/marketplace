/** Koleksiyon yönetim adresleri. İstemci bileşenleri de kullanır; sunucuya özel kod içermez. */
import { STATS_RANGE_PARAM } from "./stats";

export const COLLECTIONS_PATH = "/review/collections";
export const NEW_COLLECTION_PATH = `${COLLECTIONS_PATH}/new`;
export const COLLECTION_PATH = (id: string) => `${COLLECTIONS_PATH}/${id}`;
/** Ekrandaki zaman aralığının CSV'si (T-132 · AC-8.2.4-03). */
export const COLLECTION_STATS_CSV_PATH = (id: string, range: string) =>
  `${COLLECTION_PATH(id)}/stats.csv?${STATS_RANGE_PARAM}=${range}`;

/** Ziyaretçi sayfası (T-129). `slug` kalıcıdır; başlık değişse de adres değişmez. */
export const PUBLIC_COLLECTION_PATH = (slug: string) => `/collections/${encodeURIComponent(slug)}`;

/** Oluşturmadan sonra düzenleme ekranında aynı başlık uyarısı (`?same_title=1` · AC-8.1.1-04). */
export const SAME_TITLE_PARAM = "same_title";

/** Kapakla oluşturulan koleksiyonun kapağı yüklenemediyse düzenleme ekranında uyarı (`?cover_failed=1`). */
export const COVER_FAILED_PARAM = "cover_failed";

/** Gömme görünümü (T-131 · US-8.2.3): başka sitelerin çerçevesinde açılan, betiksiz sayfa. */
export const COLLECTION_EMBED_PATH = (slug: string) =>
  `/embed/collections/${encodeURIComponent(slug)}`;

/** Gömmedeki ürün kartı: ürün açılışını sayar, vitrindeki ürün sayfasına yönlendirir. */
export const COLLECTION_EMBED_GO_PATH = (slug: string, product_id: string) =>
  `${COLLECTION_EMBED_PATH(slug)}/go/${encodeURIComponent(product_id)}`;
