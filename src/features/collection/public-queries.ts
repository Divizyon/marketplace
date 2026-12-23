import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import { PUBLIC_CACHE_LIFE, SHOWCASE_TAGS, SIGNED_CACHE_LIFE } from "@/shared/cache/tags";
import { signPublicStorageKeys } from "@/shared/product-images/public-signed-urls";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories } from "@/shared/units/server";
import { read_color_theme } from "./color-theme";
import { COLLECTION_COVER_BUCKET } from "./cover-rules";
import { product_covers } from "./discovery-queries";
import type { CollectionSummaryData } from "./components/CollectionSummary";
import { parse_collection_query, parse_search, type RawParams } from "./public-filters";
import {
  COLLECTION_FILTER_KEYS,
  PUBLIC_COLLECTION_LOAD_FAILED,
  type CollectionFilterKey,
  type CollectionFilterOption,
  type PublicCollection,
  type PublicCollectionPage,
  type PublicCollectionProduct,
} from "./public-types";

/**
 * Koleksiyonun ziyaretçi okumaları (T-129 · US-8.2.1), oturum gerekmez. Yalnız herkese açık
 * görünümler okunur: `public_collections` ve `public_collection_products` taslak, kapalı ve tarih
 * aralığı dışındaki koleksiyonu döndürmez; `public_products` yalnız Yayında ve Arşivlendi döner.
 */

export const COLLECTION_PAGE_SIZE = 24;
const OTHER_COLLECTIONS_LIMIT = 6;
/** PostgREST `in` filtresi adrese yazılır; uzun listeler parçalanır. */
const IN_CHUNK = 100;
/** `list_public_products` bir çağrıda en fazla 100 ürün döndürür. */
const SEARCH_LIMIT = 100;
const SEARCH_MAX_CALLS = 20;

const PRODUCT_COLUMNS = "id, slug, name, summary, category, maturity, platform, platforms" as const;

function throw_read_failure(scope: string, error: { code?: string; message?: string }): never {
  console.error(`[collection] ${scope}:`, error.code, error.message);
  throw new Error(PUBLIC_COLLECTION_LOAD_FAILED);
}

async function get_public_collection_cached(slug: string): Promise<PublicCollection | null> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.collections, SHOWCASE_TAGS.collectionBySlug(slug));

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_collections")
    .select(
      "id, slug, title, description, story_markdown, color_theme, kind, allow_embed, cover_path",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw_read_failure("public_collections", error);
  // Görünüm kolonları tiplerde null olabilir; tabloda bu alanlar zorunludur.
  if (!data?.id || !data.slug || !data.title || !data.kind) return null;
  // Görünüm yalnız yayındaki koleksiyonu döndürür; kapağını ziyaretçi okuyabilir.
  const cover_url = data.cover_path
    ? ((await signPublicStorageKeys([data.cover_path], COLLECTION_COVER_BUCKET)).get(
        data.cover_path,
      ) ?? null)
    : // Yüklenmiş kapak yoksa kartlardaki gibi en çok beğenilen ürünün görseli.
      ((await product_covers(supabase, [data.id])).get(data.id) ?? null);
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    description: data.description,
    story_markdown: data.story_markdown,
    color_theme: read_color_theme(data.color_theme),
    kind: data.kind,
    allow_embed: data.allow_embed === true,
    cover_url,
  };
}

/** Yayında değilse ya da yoksa `null`; ikisi ayırt edilmez. Sayfa ve metadata aynı okumayı paylaşır. */
export const get_public_collection = cache(
  async (slug: string): Promise<Result<PublicCollection | null>> => {
    try {
      return ok(await get_public_collection_cached(slug));
    } catch {
      return fail(PUBLIC_COLLECTION_LOAD_FAILED);
    }
  },
);

async function list_other_collections_cached(): Promise<{ slug: string; title: string }[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.collections);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_collections")
    .select("slug, title")
    .order("is_featured", { ascending: false })
    .order("title")
    .limit(OTHER_COLLECTIONS_LIMIT);
  if (error) throw_read_failure("public_collections.other", error);
  return data.flatMap(({ slug, title }) => (slug && title ? [{ slug, title }] : []));
}

/** "Koleksiyon bulunamadı" ekranındaki bağlantılar: öne çıkan önce, sonra başlığa göre. */
export async function list_other_collections(): Promise<Result<{ slug: string; title: string }[]>> {
  try {
    return ok(await list_other_collections_cached());
  } catch {
    return fail(PUBLIC_COLLECTION_LOAD_FAILED);
  }
}

/** Ürünün filtre değerleri. Platform birden fazla olabilir; `platform` eski tekil alandır. */
const VALUES: Record<CollectionFilterKey, (row: ProductRow) => string[]> = {
  category: (row) => (row.category ? [row.category] : []),
  maturity: (row) => (row.maturity ? [row.maturity] : []),
  platform: (row) => (row.platforms?.length ? row.platforms : row.platform ? [row.platform] : []),
};

/**
 * Koleksiyonun bir sayfası. Üyelik ve sıra görünümden gelir. Filtre seçenekleri yalnız koleksiyonda
 * bulunan değerlerdir; bu yüzden üyelerin kart alanları birlikte okunup burada süzülür. Arama
 * veritabanındadır (`matching_ids`). Kapaklar yalnız gösterilen sayfa için imzalanır.
 */
export async function get_public_collection_page(
  collection_id: string,
  raw: RawParams,
): Promise<Result<PublicCollectionPage>> {
  const search = parse_search(raw);
  const [members, dictionaries, matches] = await Promise.all([
    read_members(collection_id),
    read_dictionaries(),
    search ? matching_ids(search) : ok(null),
  ]);
  if (!members.ok) return members;
  if (!dictionaries.ok) return dictionaries;
  if (!matches.ok) return matches;

  const rows = await read_products(members.data.map((member) => member.product_id));
  if (!rows.ok) return rows;

  const entries = members.data.flatMap((member) => {
    const row = rows.data.get(member.product_id);
    return row ? [{ ...member, row }] : [];
  });
  const present = (key: CollectionFilterKey) => {
    const used = new Set(entries.flatMap(({ row }) => VALUES[key](row)));
    return dictionaries.data[key].filter((option) => used.has(option.value));
  };
  const options = {
    category: present("category"),
    maturity: present("maturity"),
    platform: present("platform"),
  };
  const query = parse_collection_query(raw, options);

  // Filtreler VE ile birleşir; bir filtrede birden fazla değer "veya" demektir (vitrinle aynı).
  const matched = entries.filter(
    ({ row }) =>
      (!matches.data || matches.data.has(row.id)) &&
      COLLECTION_FILTER_KEYS.every(
        (key) =>
          query[key].length === 0 || VALUES[key](row).some((value) => query[key].includes(value)),
      ),
  );
  const start = (query.page - 1) * COLLECTION_PAGE_SIZE;
  const shown = matched.slice(start, start + COLLECTION_PAGE_SIZE);
  const covers = await read_covers(shown.map(({ row }) => row.id));
  const category_labels = new Map(options.category.map(({ value, label }) => [value, label]));

  const products = shown.map(({ row, curator_note, archived }): PublicCollectionProduct => {
    const platforms = new Set(VALUES.platform(row));
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      summary: row.summary ?? "",
      category: row.category ? category_labels.get(row.category)?.trim() || "Diğer" : "",
      maturity:
        row.maturity && Object.hasOwn(MATURITY_LABELS, row.maturity)
          ? (row.maturity as Maturity)
          : null,
      platforms: options.platform
        .filter(({ value }) => platforms.has(value))
        .map(({ value, label }) => ({ code: value, label })),
      cover_url: covers.get(row.id) ?? null,
      curator_note,
      archived,
    };
  });
  return ok({
    query,
    options,
    products,
    total: entries.length,
    matched: matched.length,
    page_count: Math.ceil(matched.length / COLLECTION_PAGE_SIZE),
  });
}

async function get_public_collection_summary_cached(
  collection_id: string,
): Promise<CollectionSummaryData | null> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(
    SHOWCASE_TAGS.collections,
    SHOWCASE_TAGS.collectionById(collection_id),
    SHOWCASE_TAGS.products,
  );

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .rpc("get_public_collection_summary", { p_collection_id: collection_id });
  if (error) {
    console.error("[collection] get_public_collection_summary:", error.code, error.message);
    return null;
  }
  const total = data.find((row) => row.facet === "total");
  if (!total) return null;
  const rows_of = (facet: string) =>
    data
      .filter((row) => row.facet === facet)
      .map(({ label, product_count }) => ({ label, count: product_count }));
  return {
    product_count: total.product_count,
    maturities: rows_of("maturity"),
    categories: rows_of("category"),
    technologies: rows_of("technology"),
  };
}

/**
 * Sprint ve Dönem koleksiyonunun özeti (T-132 · AC-8.2.4-01). Sayım ve sıra veritabanındadır
 * (`get_public_collection_summary`). Özet ek bilgidir: okunamazsa loglanır, şerit çizilmez.
 */
export async function get_public_collection_summary(
  collection_id: string,
): Promise<CollectionSummaryData | null> {
  return get_public_collection_summary_cached(collection_id);
}

type Member = { product_id: string; curator_note: string | null; archived: boolean };

async function read_members_cached(collection_id: string): Promise<Member[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(
    SHOWCASE_TAGS.collections,
    SHOWCASE_TAGS.collectionById(collection_id),
    SHOWCASE_TAGS.products,
  );

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_collection_products")
    .select("product_id, curator_note, product_status")
    .eq("collection_id", collection_id)
    .order("position");
  if (error) throw_read_failure("public_collection_products", error);
  return data.flatMap((row) =>
    row.product_id
      ? [
          {
            product_id: row.product_id,
            curator_note: row.curator_note?.trim() || null,
            archived: row.product_status === "archived",
          },
        ]
      : [],
  );
}

async function read_members(collection_id: string): Promise<Result<Member[]>> {
  try {
    return ok(await read_members_cached(collection_id));
  } catch {
    return fail(PUBLIC_COLLECTION_LOAD_FAILED);
  }
}

type ProductRow = {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  category: string | null;
  maturity: string | null;
  platform: string | null;
  platforms: string[] | null;
};

async function read_products_cached(sorted_ids: readonly string[]): Promise<ProductRow[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products);

  const supabase = createPublicClient();
  const chunks: string[][] = [];
  for (let start = 0; start < sorted_ids.length; start += IN_CHUNK) {
    chunks.push(sorted_ids.slice(start, start + IN_CHUNK));
  }
  const results = await Promise.all(
    chunks.map((chunk) =>
      supabase
        .schema("marketplace")
        .from("public_products")
        .select(PRODUCT_COLUMNS)
        .in("id", chunk),
    ),
  );
  const rows: ProductRow[] = [];
  for (const { data, error } of results) {
    if (error) throw_read_failure("public_products", error);
    for (const { id, slug, name, ...rest } of data) {
      if (id && slug && name) rows.push({ id, slug, name, ...rest });
    }
  }
  return rows;
}

async function read_products(ids: readonly string[]): Promise<Result<Map<string, ProductRow>>> {
  if (ids.length === 0) return ok(new Map());
  const sorted_ids = [...new Set(ids)].sort();
  try {
    const rows = await read_products_cached(sorted_ids);
    return ok(new Map(rows.map((row) => [row.id, row])));
  } catch {
    return fail(PUBLIC_COLLECTION_LOAD_FAILED);
  }
}

async function read_dictionaries_cached(): Promise<
  Record<CollectionFilterKey, CollectionFilterOption[]>
> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.dictionaries);

  const db = createPublicClient().schema("marketplace");
  const [categories, ...results] = await Promise.all([
    listUnitCategories(),
    db.from("maturity_levels").select("code, label").order("position"),
    db.from("platforms").select("code, label").order("position"),
  ]);
  const failed = results.find((result) => result.error);
  if (failed?.error) throw_read_failure("sözlükler", failed.error);
  if (!categories.ok) throw new Error(categories.error);
  const category = categories.data.map(({ code, label }) => ({ value: code, label }));
  const [maturity, platform] = results.map(({ data }) =>
    (data ?? []).map(({ code, label }) => ({ value: code, label })),
  );
  return { category, maturity, platform };
}

/** Filtre ve etiket sözlükleri, sözlükteki sırayla. */
async function read_dictionaries(): Promise<
  Result<Record<CollectionFilterKey, CollectionFilterOption[]>>
> {
  try {
    return ok(await read_dictionaries_cached());
  } catch {
    return fail(PUBLIC_COLLECTION_LOAD_FAILED);
  }
}

/**
 * Aramayla eşleşen ürün kimlikleri. Arama PostgreSQL'dedir; Türkçe İ/i, I/ı eşleşmesi oradadır.
 * Bilinen sınır: `list_public_products` arşivlenen ürünü döndürmez, o ürün aramada çıkmaz.
 * Koleksiyona özel arama fonksiyonu (divizyon-veri migration) gelince bu kısım ona geçer.
 */
async function matching_ids_cached(q: string): Promise<string[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products);

  const supabase = createPublicClient();
  const ids = new Set<string>();
  for (let call = 0; call < SEARCH_MAX_CALLS; call += 1) {
    const { data, error } = await supabase.schema("marketplace").rpc("list_public_products", {
      p_query: q,
      p_limit: SEARCH_LIMIT,
      p_offset: call * SEARCH_LIMIT,
    });
    if (error) throw_read_failure("list_public_products", error);
    const found = data ?? [];
    for (const { id } of found) ids.add(id);
    if (found.length < SEARCH_LIMIT) return [...ids];
  }
  console.error("[collection] arama sonucu üst sınırda kesildi:", ids.size);
  return [...ids];
}

async function matching_ids(q: string): Promise<Result<Set<string>>> {
  try {
    return ok(new Set(await matching_ids_cached(q)));
  } catch {
    return fail(PUBLIC_COLLECTION_LOAD_FAILED);
  }
}

async function read_covers_cached(
  sorted_ids: readonly string[],
): Promise<[string, string | null][]> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("product_id, storage_key, kind")
    .in("kind", ["cover", "logo"])
    .in("product_id", sorted_ids);
  if (error) console.error("[collection] public_product_images:", error.code, error.message);
  const keys = new Map<string, string>();
  // Kartta yalnız ikon var: logo varsa logo, yoksa kapak (T-156).
  for (const { product_id, storage_key, kind } of data ?? []) {
    if (!product_id || !storage_key) continue;
    if (kind === "logo" || !keys.has(product_id)) keys.set(product_id, storage_key);
  }
  const urls = await signPublicStorageKeys([...keys.values()]);
  return [...keys].map(([id, key]) => [id, urls.get(key) ?? null]);
}

/** Kapaklar süstür: okunamazsa yer tutucu gösterilir, liste yine açılır. */
async function read_covers(ids: readonly string[]): Promise<Map<string, string | null>> {
  if (ids.length === 0) return new Map();
  const sorted_ids = [...new Set(ids)].sort();
  return new Map(await read_covers_cached(sorted_ids));
}
