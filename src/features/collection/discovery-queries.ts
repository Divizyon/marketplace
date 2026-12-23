import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import { PUBLIC_CACHE_LIFE, SHOWCASE_TAGS, SIGNED_CACHE_LIFE } from "@/shared/cache/tags";
import { signPublicStorageKeys } from "@/shared/product-images/public-signed-urls";
import type { Maturity } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories } from "@/shared/units/server";
import { COLLECTION_AREAS, read_collection_area, type CollectionArea } from "./area";
import { read_color_theme, type CollectionColorTheme } from "./color-theme";
import { COLLECTION_COVER_BUCKET } from "./cover-rules";

/**
 * Koleksiyonları keşfetme okumaları (T-130 · US-8.2.2). Ziyaretçi yalnızca herkese açık görünümleri
 * okur: `public_collections` ve `public_collection_products` yayın durumunu ve tarih aralığını
 * kendileri denetler; taslak, kapalı ve süresi dolmuş koleksiyon dönmez.
 *
 * Vitrin ana sayfası ve ürün detayı koleksiyonlar okunamasa da çalışır: bu okumalar hatayı loglar ve
 * boş döner, alan çizilmez. Yalnızca "Tümünü gör" sayfası hatayı gösterir.
 *
 * Arşivlenen ürün keşiften çıkar: ilk ürünlerde ve önerilerde yer almaz, ürün sayısına dahildir
 * (koleksiyon sayfasında "Arşiv" rozetiyle durur).
 */

type Supabase = ReturnType<typeof createPublicClient>;

/** Ana sayfa şeridindeki en fazla kart (AC-8.2.2-02); kalanı "Tümünü gör"dedir. */
export const STRIP_LIMIT = 12;
/** "Tümünü gör" sayfasında sayfa başına koleksiyon. */
export const DISCOVERY_PAGE_SIZE = 24;
/** Öne çıkan koleksiyonun ilk ürünleri (AC-8.2.2-01) ve ürün detayındaki öneriler (AC-8.2.2-03). */
export const PRODUCT_LIMIT = 4;

const COLLECTION_COLUMNS = "id, slug, title, description, color_theme, cover_path" as const;

export type DiscoveryCollection = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  /** `null`: ziyaretçinin kendi teması. */
  color_theme: CollectionColorTheme | null;
  /** Kapak dosyası; görünüm yalnız yayındaki koleksiyonu döndürdüğü için ziyaretçi okuyabilir. */
  cover_path: string | null;
};

/** Kapağın imzalı adresi; kapak yoksa ya da imzalanamadıysa `null` (yer tutucu çizilir). */
export type CoveredCollection = DiscoveryCollection & { cover_url: string | null };

/** `product_count` okunamazsa `null`: kart sayısız çizilir. */
export type CountedCollection = CoveredCollection & { product_count: number | null };

export type DiscoveryProduct = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  category: string;
  maturity: Maturity | null;
  coverUrl: string | null;
};

export type FeaturedCollectionData = CoveredCollection & { products: DiscoveryProduct[] };

/** Alanı seçilmiş koleksiyon (T-137): vitrinin üst satırındaki sağ kartta alan sırasıyla döner. */
export type AreaCollectionData = FeaturedCollectionData & { area: CollectionArea };

export type HomeCollectionsData = {
  featured: FeaturedCollectionData | null;
  /** Alan sırasıyla (Yazılım, Yeni Medya, Animasyon), aynı alanda başlığa göre. Boşsa öne çıkan gösterilir. */
  areas: AreaCollectionData[];
  strip: CountedCollection[];
};

/** Sağ kartta dönen en fazla koleksiyon. */
export const AREA_LIMIT = 9;

function log(scope: string, error: { message: string }) {
  console.error(`[collection] ${scope}:`, error.message);
}

/** Görünüm kolonları tipte boş olabilir görünür; kimliği, adresi ya da başlığı olmayan atlanır. */
function to_collections(
  rows: readonly { [K in keyof DiscoveryCollection]: string | null }[],
): DiscoveryCollection[] {
  return rows.flatMap(({ id, slug, title, description, color_theme, cover_path }) =>
    id && slug && title
      ? [
          {
            id,
            slug,
            title,
            description: description?.trim() || null,
            color_theme: read_color_theme(color_theme),
            cover_path,
          },
        ]
      : [],
  );
}

/** `public_product_likes` görünümünün dar tipi (üretilen tipte yok). */
type LikesDb = {
  from(view: "public_product_likes"): {
    select(columns: string): {
      in(
        column: string,
        values: string[],
      ): PromiseLike<{
        data: { product_id: string | null; likes: number | null }[] | null;
        error: { message: string } | null;
      }>;
    };
  };
};

/** Koleksiyon üyeliği okunurken en fazla bu kadar satır alınır. */
const MEMBER_ROW_LIMIT = 5000;

/**
 * Yüklenmiş kapağı olmayan koleksiyonların kapağı: koleksiyondaki kapaklı Yayında ürünlerden en çok
 * beğenilenin görseli; beğeni eşitse en çok görüntülenen, o da eşitse koleksiyondaki ilk ürün.
 * Okunamazsa harita boş kalır, kart eskisi gibi renk zemininde çizilir.
 */
export async function product_covers(
  supabase: Supabase,
  collection_ids: readonly string[],
): Promise<Map<string, string>> {
  if (collection_ids.length === 0) return new Map();
  const db = supabase.schema("marketplace");
  const members = await db
    .from("public_collection_products")
    .select("collection_id, product_id")
    .in("collection_id", [...collection_ids])
    .eq("product_status", "published")
    .order("position")
    .limit(MEMBER_ROW_LIMIT);
  if (members.error) {
    log("kapak ürünleri", members.error);
    return new Map();
  }
  const product_ids = [
    ...new Set((members.data ?? []).flatMap((m) => (m.product_id ? [m.product_id] : []))),
  ];
  if (product_ids.length === 0) return new Map();

  const [images, likes, views] = await Promise.all([
    db
      .from("public_product_images")
      .select("product_id, storage_key")
      .eq("kind", "cover")
      .in("product_id", product_ids),
    // `public_product_likes` henüz üretilen tipte yok (showcase/engagement-db.ts); yalnız bu iki kolon okunur.
    (db as unknown as LikesDb)
      .from("public_product_likes")
      .select("product_id, likes")
      .in("product_id", product_ids),
    db
      .from("public_product_views_30d")
      .select("product_id, views_30d")
      .in("product_id", product_ids),
  ]);
  if (images.error) {
    log("ürün kapakları", images.error);
    return new Map();
  }
  const keys = new Map(
    (images.data ?? []).flatMap(({ product_id, storage_key }) =>
      product_id && storage_key ? [[product_id, storage_key] as const] : [],
    ),
  );
  const urls = await signPublicStorageKeys([...keys.values()]);
  const viewed = new Map(
    (views.data ?? []).flatMap((v) =>
      v.product_id ? [[v.product_id, v.views_30d ?? 0] as const] : [],
    ),
  );

  if (likes.error) log("ürün beğenileri", likes.error);
  const liked = new Map(
    (likes.data ?? []).flatMap((l) =>
      l.product_id ? [[l.product_id, l.likes ?? 0] as const] : [],
    ),
  );

  const best = new Map<string, { url: string; likes: number; views: number }>();
  for (const { collection_id, product_id } of members.data ?? []) {
    const url = product_id ? urls.get(keys.get(product_id) ?? "") : undefined;
    if (!collection_id || !product_id || !url) continue;
    const candidate = {
      url,
      likes: liked.get(product_id) ?? 0,
      views: viewed.get(product_id) ?? 0,
    };
    const current = best.get(collection_id);
    // Kesin büyükse değişir: eşitlikte koleksiyondaki ilk ürün kalır.
    if (
      !current ||
      candidate.likes > current.likes ||
      (candidate.likes === current.likes && candidate.views > current.views)
    ) {
      best.set(collection_id, candidate);
    }
  }
  return new Map([...best].map(([id, { url }]) => [id, url]));
}

/** Kapaklar tek istekte imzalanır; yüklenmiş kapağı olmayana ürün görseli kapak olur. */
async function with_covers(
  supabase: Supabase,
  collections: readonly DiscoveryCollection[],
): Promise<CoveredCollection[]> {
  const paths = collections.flatMap(({ cover_path }) => (cover_path ? [cover_path] : []));
  const [urls, fallback] = await Promise.all([
    signPublicStorageKeys(paths, COLLECTION_COVER_BUCKET),
    product_covers(
      supabase,
      collections.flatMap(({ id, cover_path }) => (cover_path ? [] : [id])),
    ),
  ]);
  return collections.map((collection) => ({
    ...collection,
    cover_url: collection.cover_path
      ? (urls.get(collection.cover_path) ?? null)
      : (fallback.get(collection.id) ?? null),
  }));
}

/** Sayı veritabanında sayılır: satır okumak PostgREST'in satır sınırında eksik kalırdı. */
async function with_counts(
  supabase: Supabase,
  collections: readonly DiscoveryCollection[],
): Promise<CountedCollection[]> {
  const covered = await with_covers(supabase, collections);
  return Promise.all(
    covered.map(async (collection) => {
      const { count, error } = await supabase
        .schema("marketplace")
        .from("public_collection_products")
        .select("product_id", { count: "exact", head: true })
        .eq("collection_id", collection.id);
      if (error) log("ürün sayısı", error);
      return { ...collection, product_count: error ? null : count };
    }),
  );
}

/** Koleksiyonun sırasıyla ilk Yayında ürünleri; `exclude` ürün detayındaki ürünün kendisidir. */
async function list_first_products(
  supabase: Supabase,
  collection_id: string,
  exclude?: string,
): Promise<DiscoveryProduct[]> {
  const db = supabase.schema("marketplace");
  let members_query = db
    .from("public_collection_products")
    .select("product_id")
    .eq("collection_id", collection_id)
    .eq("product_status", "published");
  if (exclude) members_query = members_query.neq("product_id", exclude);
  const members = await members_query.order("position").limit(PRODUCT_LIMIT);
  if (members.error) {
    log("koleksiyon ürünleri", members.error);
    return [];
  }
  const ids = members.data.flatMap(({ product_id }) => (product_id ? [product_id] : []));
  if (ids.length === 0) return [];

  const [products, covers, categories] = await Promise.all([
    db
      .from("public_products")
      .select("id, slug, name, summary, category, maturity")
      .eq("status", "published")
      .in("id", ids),
    db
      .from("public_product_images")
      .select("product_id, storage_key, kind")
      .in("kind", ["cover", "logo"])
      .in("product_id", ids),
    listUnitCategories(),
  ]);
  if (products.error) {
    log("ürün bilgileri", products.error);
    return [];
  }
  // Kapak okunamazsa kart yer tutucuyla çizilir.
  if (covers.error) log("ürün kapakları", covers.error);

  // İkon: logo varsa logo, yoksa kapak (T-156).
  const keys = new Map<string, string>();
  for (const { product_id, storage_key, kind } of covers.data ?? []) {
    if (!product_id || !storage_key) continue;
    if (kind === "logo" || !keys.has(product_id)) keys.set(product_id, storage_key);
  }
  const urls = await signPublicStorageKeys([...keys.values()]);
  const labels = new Map(
    (categories.ok ? categories.data : []).map(({ code, label }) => [code, label]),
  );
  const by_id = new Map(products.data.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = by_id.get(id);
    if (!row?.slug) return [];
    return [
      {
        id,
        slug: row.slug,
        name: row.name ?? "",
        summary: row.summary ?? "",
        category: row.category ? labels.get(row.category)?.trim() || "Diğer" : "",
        // Değer kümesini tablodaki kısıt garanti eder; tipte string gelir (docs/kararlar.md · B-16).
        maturity: row.maturity as Maturity | null,
        coverUrl: urls.get(keys.get(id) ?? "") ?? null,
      },
    ];
  });
}

async function load_featured(supabase: Supabase): Promise<FeaturedCollectionData | null> {
  // Veritabanında en fazla bir öne çıkan vardır (`collections_one_featured_idx`).
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_collections")
    .select(COLLECTION_COLUMNS)
    .eq("is_featured", true)
    .limit(1);
  if (error) {
    log("öne çıkan", error);
    return null;
  }
  const [collection] = await with_covers(supabase, to_collections(data));
  if (!collection) return null;
  return { ...collection, products: await list_first_products(supabase, collection.id) };
}

/**
 * Alanı seçilmiş yayındaki koleksiyonlar (T-137). Okunamazsa (ör. `area` kolonu henüz yoksa) boş döner;
 * sağ kart öne çıkan koleksiyona düşer.
 */
async function load_areas(supabase: Supabase): Promise<AreaCollectionData[]> {
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_collections")
    .select(`${COLLECTION_COLUMNS}, area` as const)
    .not("area", "is", null)
    .order("title")
    .order("id")
    .limit(AREA_LIMIT);
  if (error) {
    log("alanlar", error);
    return [];
  }
  const area_of = new Map(data.map((row) => [row.id, read_collection_area(row.area)]));
  const collections = to_collections(data)
    .flatMap((collection) => {
      const area = area_of.get(collection.id);
      return area ? [{ collection, area }] : [];
    })
    // Sıralama kararlıdır: aynı alanda başlık sırası korunur.
    .sort((a, b) => COLLECTION_AREAS.indexOf(a.area) - COLLECTION_AREAS.indexOf(b.area));
  const covered = await with_covers(
    supabase,
    collections.map(({ collection }) => collection),
  );
  return Promise.all(
    covered.map(async (collection, i) => ({
      ...collection,
      area: collections[i].area,
      products: await list_first_products(supabase, collection.id),
    })),
  );
}

async function load_strip(supabase: Supabase): Promise<CountedCollection[]> {
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_collections")
    .select(COLLECTION_COLUMNS)
    .order("title")
    .order("id")
    .limit(STRIP_LIMIT);
  if (error) {
    log("şerit", error);
    return [];
  }
  return with_counts(supabase, to_collections(data));
}

async function load_home_collections_cached(): Promise<HomeCollectionsData> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.collections, SHOWCASE_TAGS.products);

  const supabase = createPublicClient();
  const [featured, areas, strip] = await Promise.all([
    load_featured(supabase),
    load_areas(supabase),
    load_strip(supabase),
  ]);
  return { featured, areas, strip };
}

/** Vitrin ana sayfasının koleksiyon alanları (AC-8.2.2-01, -02). */
export async function load_home_collections(): Promise<HomeCollectionsData> {
  return load_home_collections_cached();
}

async function list_discovery_page_cached(
  page: number,
): Promise<{ items: CountedCollection[]; has_next: boolean }> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.collections, SHOWCASE_TAGS.products);

  const supabase = createPublicClient();
  const from = (page - 1) * DISCOVERY_PAGE_SIZE;
  // Bir fazla satır yalnızca sonraki sayfanın varlığını gösterir.
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_collections")
    .select(COLLECTION_COLUMNS)
    .order("title")
    .order("id")
    .range(from, from + DISCOVERY_PAGE_SIZE);
  if (error) {
    log("liste", error);
    throw new Error("Koleksiyonlar şu an yüklenemiyor.");
  }
  return {
    items: await with_counts(supabase, to_collections(data.slice(0, DISCOVERY_PAGE_SIZE))),
    has_next: data.length > DISCOVERY_PAGE_SIZE,
  };
}

/** "Tümünü gör" (AC-8.2.2-02): yayındaki bütün koleksiyonlar, başlık sırasıyla sayfalı. */
export async function list_discovery_page(
  page: number,
): Promise<Result<{ items: CountedCollection[]; has_next: boolean }>> {
  try {
    return ok(await list_discovery_page_cached(page));
  } catch {
    return fail("Koleksiyonlar şu an yüklenemiyor.");
  }
}

async function read_product_collections(
  supabase: Supabase,
  product_id: string,
): Promise<DiscoveryCollection[]> {
  const db = supabase.schema("marketplace");
  const members = await db
    .from("public_collection_products")
    .select("collection_id")
    .eq("product_id", product_id);
  if (members.error) {
    log("ürünün koleksiyonları", members.error);
    return [];
  }
  const ids = members.data.flatMap(({ collection_id }) => (collection_id ? [collection_id] : []));
  if (ids.length === 0) return [];

  const { data, error } = await db
    .from("public_collections")
    .select(COLLECTION_COLUMNS)
    .in("id", ids)
    .order("is_featured", { ascending: false })
    .order("title")
    .order("id");
  if (error) {
    log("ürünün koleksiyonları", error);
    return [];
  }
  return to_collections(data);
}

async function list_product_collections_cached(product_id: string): Promise<DiscoveryCollection[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(
    SHOWCASE_TAGS.collections,
    SHOWCASE_TAGS.products,
    SHOWCASE_TAGS.productById(product_id),
  );

  return read_product_collections(createPublicClient(), product_id);
}

/**
 * Ürünün yayındaki koleksiyonları (AC-8.2.2-03): önce öne çıkan, sonra başlık sırası. Etiketler ve
 * öneri bölümü aynı istekte bu okumayı paylaşır (`cache`).
 */
export const list_product_collections = cache(
  async (product_id: string): Promise<DiscoveryCollection[]> =>
    list_product_collections_cached(product_id),
);

async function load_related_products_cached(
  product_id: string,
): Promise<{ collection: DiscoveryCollection; products: DiscoveryProduct[] } | null> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  cacheTag(
    SHOWCASE_TAGS.collections,
    SHOWCASE_TAGS.products,
    SHOWCASE_TAGS.productById(product_id),
  );

  const supabase = createPublicClient();
  const collections = await read_product_collections(supabase, product_id);
  if (collections.length === 0) return null;
  for (const collection of collections) {
    const products = await list_first_products(supabase, collection.id, product_id);
    if (products.length > 0) return { collection, products };
  }
  return null;
}

/** "Bu koleksiyondaki diğer ürünler" (AC-8.2.2-03): başka Yayında ürünü olan ilk koleksiyondan. */
export async function load_related_products(
  product_id: string,
): Promise<{ collection: DiscoveryCollection; products: DiscoveryProduct[] } | null> {
  return load_related_products_cached(product_id);
}
