import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import type { Maturity } from "@/shared/product-status";
import { DEFAULT_SORT, FILTER_KEYS } from "./filters";
import { toLookup, type ProductLookup, type PublicProductRow } from "./lookup";
import type {
  FilterOption,
  FilterOptions,
  ShowcaseLink,
  ShowcaseProduct,
  ShowcaseQuery,
} from "./types";

/**
 * OKUMA KALIBI (her feature'ın queries.ts dosyası böyle yazılır):
 *  1) Sunucu istemcisini al (kullanıcının oturumuyla → RLS çalışır)
 *  2) Yalnızca gereken kolonları seç (`*` değil) — vitrinde sadece herkese açık alanlar
 *  3) Hata varsa logla ve Result döndür; exception fırlatma
 *
 * Vitrin tablolardan okumaz: eski tablo okuma izinleri kapatılacak (Tech Lead). Detay
 * `marketplace.public_products` görünümünden, liste ve arama yalnızca vitrin görünümlerini okuyan
 * `marketplace.list_public_products` fonksiyonundan gelir. Görünüm silinmiş ürünü ve Yayında / Arşivlendi dışındaki
 * durumları döndürmez, `is_deleted` kolonu da yoktur. Bu yüzden kodda silinmişlik süzülmez.
 */
const VIEW = "public_products";

// Ziyaretçiye açık alanlar (ADR v8 §2). Gerekçe, Ürün Sahibi, işlem geçmişi görünümde de yoktur.
const DETAIL_COLUMNS =
  "id, slug, name, summary, description, category, maturity, status, updated_at" as const;

const PAGE_SIZE = 24; // TODO: sayfa boyutu uygulamada belirlenecek (ADR v8 §4.5)

const NO_FILTER: ShowcaseQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  source: [],
  sort: DEFAULT_SORT,
};

/**
 * Vitrin listesi ve araması: yalnızca Yayında ürünler (AC-3.3.1-01). Liste, filtre, arama ve sıralama
 * tek sorguda, `marketplace.list_public_products` fonksiyonunda yapılır (divizyon-veri; ADR v8 §4.5):
 * - Filtrelerin hepsiyle eşleşir; bir filtrede birden fazla değer "veya" demektir (AC-3.4.1-01).
 * - Arama ad, özet, açıklama ve teknoloji etiketinde, büyük/küçük harf ve Türkçe İ/i, I/ı farkı
 *   gözetmeden yapılır; ad/özet eşleşmeleri üstte gelir (AC-3.4.2-01). Normalizasyon veritabanındadır.
 * - Seçilen sıralama (her alaka grubunun içinde) sayfa sınırından önce uygulanır, en sonda `id`.
 * Fonksiyon yalnızca vitrin görünümlerini okur; arşiv, taslak ve silinmiş ürün dönmez.
 * Filtre değerleri ve arama metni çağırana gelmeden doğrulanmıştır (filters.ts · parseShowcaseQuery).
 */
export async function listPublishedProducts(
  query: ShowcaseQuery = NO_FILTER,
): Promise<Result<ShowcaseProduct[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_public_products", {
    p_query: query.q,
    p_categories: query.category,
    p_maturities: query.maturity,
    p_platforms: query.platform,
    p_sources: query.source,
    p_sort: query.sort,
    p_limit: PAGE_SIZE,
  });

  if (error) {
    console.error("[showcase] listPublishedProducts:", error.message);
    return fail("Ürünler şu an yüklenemiyor.");
  }
  // Kimliği ya da adresi olmayan kart açılamaz, atlanır.
  return ok(
    (data ?? []).flatMap((p) =>
      p.id && p.slug
        ? [
            {
              id: p.id,
              slug: p.slug,
              name: p.name ?? "",
              summary: p.summary ?? "",
              category: p.category ?? "",
              // Değer kümesini tablodaki check kısıtı garanti eder; tipte string gelir.
              maturity: p.maturity as Maturity | null,
            },
          ]
        : [],
    ),
  );
}

const DICTIONARIES = {
  category: "categories",
  maturity: "maturity_levels",
  platform: "platforms",
  source: "sources",
} as const;

/**
 * Filtre seçenekleri (AC-3.4.1-01). Değerler koda yazılmaz; ziyaretçiye açık marketplace sözlük
 * tablolarından, sözlükteki sırayla okunur. Adresteki değerler bu listeyle doğrulanır.
 */
export async function listShowcaseFilterOptions(): Promise<Result<FilterOptions>> {
  const supabase = await createClient();
  const db = supabase.schema("marketplace");
  const results = await Promise.all(
    FILTER_KEYS.map((key) => db.from(DICTIONARIES[key]).select("code, label").order("position")),
  );

  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("[showcase] listShowcaseFilterOptions:", failed.error.message);
    return fail("Filtreler şu an yüklenemiyor.");
  }

  const toOptions = (rows: { code: string; label: string }[] | null): FilterOption[] =>
    (rows ?? []).map((r) => ({ value: r.code, label: r.label }));
  const [category, maturity, platform, source] = results.map((r) => toOptions(r.data));
  return ok({ category, maturity, platform, source });
}

/**
 * Ürün detay: Yayında ve Arşivlendi ürünler açılır, diğer her durum 404'e gider (AC-3.1.1-04).
 * Durum kararı `toLookup`'tadır (lookup.ts). Sayfa ve `generateMetadata` (noindex) aynı isteği
 * paylaşır: `cache` bir istek içinde sorguyu tek sefere indirir.
 */
export const getPublicProductBySlug = cache(
  async (slug: string): Promise<Result<ProductLookup>> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .schema("marketplace")
      .from(VIEW)
      .select(DETAIL_COLUMNS)
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      console.error("[showcase] getPublicProductBySlug:", error.message);
      return fail("Ürün yüklenemedi.");
    }
    if (!data?.id) return ok({ kind: "not_found" });
    return ok(toLookup(data as PublicProductRow)); // maturity: yukarıdaki not
  },
);

/** Herkese açık bağlantılar (AC-3.2.1-01). Kontrol sonucu ve zamanı görünümde yer almaz. */
export async function listPublicProductLinks(productId: string): Promise<Result<ShowcaseLink[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_links")
    .select("link_type, title, url")
    .eq("product_id", productId)
    .order("link_type");

  if (error) {
    console.error("[showcase] listPublicProductLinks:", error.message);
    return fail("Bağlantılar şu an yüklenemiyor.");
  }

  return ok(
    data.flatMap(({ link_type, title, url }) => {
      if (!link_type || !title?.trim() || !url) return [];
      const parsed = URL.parse(url);
      if (!parsed || parsed.protocol !== "https:" || parsed.username || parsed.password) return [];
      return [{ linkType: link_type, title, url: parsed.href }];
    }),
  );
}
