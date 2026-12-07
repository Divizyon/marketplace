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
  SortKey,
} from "./types";

/**
 * OKUMA KALIBI (her feature'ın queries.ts dosyası böyle yazılır):
 *  1) Sunucu istemcisini al (kullanıcının oturumuyla → RLS çalışır)
 *  2) Yalnızca gereken kolonları seç (`*` değil) — vitrinde sadece herkese açık alanlar
 *  3) Hata varsa logla ve Result döndür; exception fırlatma
 *
 * Vitrin YALNIZCA `marketplace.public_products` görünümünden okur, tablolardan okumaz: eski tablo
 * okuma izinleri kapatılacak (Tech Lead). Görünüm silinmiş ürünü ve Yayında / Arşivlendi dışındaki
 * durumları döndürmez, `is_deleted` kolonu da yoktur. Bu yüzden kodda silinmişlik süzülmez.
 */
const VIEW = "public_products";

// Ziyaretçiye açık alanlar (ADR v8 §2). Gerekçe, Ürün Sahibi, işlem geçmişi görünümde de yoktur.
const CARD_COLUMNS = "id, slug, name, summary, category, maturity" as const;
const DETAIL_COLUMNS =
  "id, slug, name, summary, description, category, maturity, status, updated_at" as const;

const PAGE_SIZE = 24; // TODO: sayfa boyutu uygulamada belirlenecek (ADR v8 §4.5)

// Sıralama kolonları (AC-3.4.1-01). A–Z sırası veritabanının harf sıralama (collation) ayarına bağlıdır.
const SORT_COLUMNS: Record<
  SortKey,
  { column: "published_at" | "updated_at" | "name"; ascending: boolean }
> = {
  newest: { column: "published_at", ascending: false },
  updated: { column: "updated_at", ascending: false },
  name: { column: "name", ascending: true },
};

const NO_FILTER: ShowcaseQuery = {
  category: [],
  maturity: [],
  platform: [],
  source: [],
  sort: DEFAULT_SORT,
};

/**
 * Vitrin listesi: yalnızca Yayında ürünler (AC-3.3.1-01). Seçilen filtrelerin hepsiyle eşleşir; bir
 * filtrede birden fazla değer "veya" demektir (AC-3.4.1-01). Varsayılan sıra en yeni yayın üstte.
 * Görünümde Arşivlendi ürünler de vardır (doğrudan bağlantı için), bu yüzden `status` süzgeci gereklidir.
 * Filtre değerleri çağırana gelmeden sözlükle doğrulanmıştır (filters.ts · parseShowcaseQuery).
 */
export async function listPublishedProducts(
  query: ShowcaseQuery = NO_FILTER,
): Promise<Result<ShowcaseProduct[]>> {
  const supabase = await createClient();
  let request = supabase
    .schema("marketplace")
    .from(VIEW)
    .select(CARD_COLUMNS)
    .eq("status", "published");
  for (const key of FILTER_KEYS) {
    if (query[key].length > 0) request = request.in(key, query[key]);
  }
  const { column, ascending } = SORT_COLUMNS[query.sort];
  const { data, error } = await request
    .order(column, { ascending })
    .order("id") // aynı değerli kayıtlar her açılışta aynı sırada gelsin
    .limit(PAGE_SIZE);

  if (error) {
    console.error("[showcase] listPublishedProducts:", error.message);
    return fail("Ürünler şu an yüklenemiyor.");
  }
  // Görünüm kolonları tipte hep nullable gelir. Kimliği ya da adresi olmayan kart açılamaz, atlanır.
  return ok(
    data.flatMap((p) =>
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
