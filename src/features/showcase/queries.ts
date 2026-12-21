import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { createClient, createPublicClient } from "@/lib/supabase/server";
import { PUBLIC_CACHE_LIFE, SHOWCASE_TAGS, SIGNED_CACHE_LIFE } from "@/shared/cache/tags";
import { listPeriods } from "@/shared/periods/queries";
import type {
  ProductDetailImage,
  ProductDetailMember,
} from "@/shared/product-detail/ProductDetail";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { signAvatarKeys } from "@/shared/participant-profile/avatar-urls";
import { participantProfilePath } from "@/shared/participant-profile/paths";
import { checkHttpsUrl, LINK_TYPES, type LinkType } from "@/shared/product-rules/links";
import { fail, ok, type Result } from "@/shared/result";
import { team_schema } from "@/shared/team/database";
import { type SprintRow, withSprintLabels } from "@/shared/sprints/types";
import type { Maturity } from "@/shared/product-status";
import { DEFAULT_SORT, normalizeSearch } from "./filters";
import { toLookup, type ProductLookup, type PublicProductRow } from "./lookup";
import { filterAndRankPeople, SHOWCASE_PEOPLE_LIMIT, type ShowcasePerson } from "./people-search";
import type { ShowcasePeriod } from "./periods";
import type {
  FilterOption,
  FilterOptions,
  ShowcaseLink,
  ShowcasePage,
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
  "id, slug, name, summary, description, category, platform, platforms, partner_id, maturity, status, updated_at, video_url, support_email" as const;

/** Vitrin listesinde sayfa başına kart sayısı (AC-3.3.1-01; #69 ve #78 arasındaki sayfalama sözleşmesi). */
export const PAGE_SIZE = 12;

/** `p_offset` Postgres `integer`'dır; bunu aşan sayfa sorguya gitmez, boş sayfa döner. */
const MAX_OFFSET = 2_147_483_647;

const NO_FILTER: ShowcaseQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  source: [],
  technology: [],
  sprint: [],
  period: [],
  sort: DEFAULT_SORT,
  page: 1,
};

/**
 * Vitrin listesi ve araması: yalnızca Yayında ürünler (AC-3.3.1-01). Liste, filtre, arama ve sıralama
 * tek sorguda, `marketplace.list_public_products` fonksiyonunda yapılır (divizyon-veri; ADR v8 §4.5):
 * - Filtrelerin hepsiyle eşleşir; bir filtrede birden fazla değer "veya" demektir (AC-3.4.1-01).
 * - Arama ad, özet, açıklama ve teknoloji etiketinde, büyük/küçük harf ve Türkçe İ/i, I/ı farkı
 *   gözetmeden yapılır; ad/özet eşleşmeleri üstte gelir (AC-3.4.2-01). Normalizasyon veritabanındadır.
 * - Seçilen sıralama (her alaka grubunun içinde) sayfa sınırından önce uygulanır, en sonda `id`;
 *   bu kararlı sıra sayesinde `p_offset` ile sayfalama tekrar ya da atlama üretmez.
 * - Sayfa başına PAGE_SIZE kart. Fonksiyon toplam sayı döndürmez: bir fazla satır istenir, o satır
 *   yalnızca sonraki sayfanın varlığını gösterir ve listeye girmez.
 * - Sprint filtresinde yalnızca kaynağı Sprint case olan ürünler eşleşir (PO kararı 10 Ara); kural
 *   fonksiyondadır.
 * - Dönem filtresi (`p_periods`, AC-6.4.1) aynı kurala uyar. "En Yeni" sıralaması önce dönemin
 *   başlangıcına, sonra yayın tarihine göre yeniden eskiyedir; dönemi olmayan ürünler sonda kalır
 *   (PO kararı 12 Ara). Kural fonksiyondadır (divizyon-veri#236).
 * Fonksiyon yalnızca vitrin görünümlerini okur; arşiv, taslak ve silinmiş ürün dönmez.
 * Filtre değerleri ve arama metni çağırana gelmeden doğrulanmıştır (filters.ts · parseShowcaseQuery).
 */
export async function listPublishedProducts(
  query: ShowcaseQuery = NO_FILTER,
  platformOptions: readonly FilterOption[] = [],
): Promise<Result<ShowcasePage>> {
  const rows = await fetchPublishedRows(query);
  return rows.ok ? ok(toShowcasePage(rows.data, platformOptions)) : rows;
}

/** `list_public_products` satırı (veritabanı tiplerinden; `platforms` db:types yenilenince eklenecek). */
export type PublishedRow =
  Database["marketplace"]["Functions"]["list_public_products"]["Returns"][number] & {
    platforms?: string[] | null;
  };

/** `list_public_products` için satır penceresi (`p_limit`, `p_offset`). */
export type RowWindow = { limit: number; offset: number };

async function readPublishedRowsCached(
  query: ShowcaseQuery,
  range: RowWindow,
): Promise<PublishedRow[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products);

  const supabase = await createPublicClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_public_products", {
    p_query: query.q,
    p_categories: query.category,
    p_maturities: query.maturity,
    p_platforms: query.platform,
    p_sources: query.source,
    p_technologies: query.technology,
    // Adresteki sprint kimlikleri metindir; fonksiyon bigint[] bekler.
    p_sprints: query.sprint.map(Number),
    p_periods: query.period,
    p_sort: query.sort,
    p_limit: range.limit,
    p_offset: range.offset,
  });

  if (error) {
    console.error("[showcase] listPublishedProducts:", error.message);
    throw new Error(error.message);
  }
  return data ?? [];
}

/**
 * listPublishedProducts'ın veritabanı adımı: kartlara çevirmeden ham satırları döndürür. Varsayılan
 * pencere sayfalı listedir (en fazla PAGE_SIZE + 1 satır, `query.page`'e göre). Platform etiketi
 * gerektirmediği için filtre sözlükleriyle aynı anda çalışabilir (grid-actions · load_showcase_grid).
 */
export async function fetchPublishedRows(
  query: ShowcaseQuery,
  range: RowWindow = { limit: PAGE_SIZE + 1, offset: (query.page - 1) * PAGE_SIZE },
): Promise<Result<PublishedRow[]>> {
  if (range.offset > MAX_OFFSET) return ok([]);

  const normalized: ShowcaseQuery = {
    ...query,
    category: [...query.category].sort(),
    maturity: [...query.maturity].sort(),
    platform: [...query.platform].sort(),
    source: [...query.source].sort(),
    technology: [...query.technology].sort(),
    sprint: [...query.sprint].sort(),
    period: [...query.period].sort(),
  };

  try {
    return ok(await readPublishedRowsCached(normalized, range));
  } catch {
    return fail("Ürünler şu an yüklenemiyor.");
  }
}

/** `list_public_products` · `p_limit` üst sınırı (divizyon-veri · vitrin-okuma.md: 1–100). */
export const PERIOD_BATCH_SIZE = 100;

/** Bir dönem için okunacak en fazla parti: sonsuz döngüye karşı güvence (100 × 20 = 2000 ürün). */
const MAX_PERIOD_BATCHES = 20;

/**
 * Vitrin dönem bölümü: seçimle eşleşen, verilen dönemdeki Yayında ürünlerin tamamı (sayfalama yok).
 * Seçimdeki dönem süzgeci yok sayılır, yerine bu dönem gider. Satırlar PERIOD_BATCH_SIZE'lık
 * partilerle okunur; parti dolu dönerse sıradaki istenir. Sıra seçilen sıralamadır (`query.sort`).
 */
export async function fetchPeriodRows(
  query: ShowcaseQuery,
  periodId: string,
): Promise<Result<PublishedRow[]>> {
  const scoped: ShowcaseQuery = { ...query, period: [periodId], page: 1 };
  const rows: PublishedRow[] = [];
  for (let batch = 0; batch < MAX_PERIOD_BATCHES; batch += 1) {
    const part = await fetchPublishedRows(scoped, {
      limit: PERIOD_BATCH_SIZE,
      offset: batch * PERIOD_BATCH_SIZE,
    });
    if (!part.ok) return part;
    rows.push(...part.data);
    if (part.data.length < PERIOD_BATCH_SIZE) break;
  }
  return ok(rows);
}

/** listPublishedProducts'ın çeviri adımı: ham satırlardan bir vitrin sayfası (en fazla PAGE_SIZE kart). */
export function toShowcasePage(
  rows: readonly PublishedRow[],
  platformOptions: readonly FilterOption[] = [],
): ShowcasePage {
  return {
    products: toShowcaseProducts(rows.slice(0, PAGE_SIZE), platformOptions),
    hasNextPage: rows.length > PAGE_SIZE,
  };
}

/** Ham satırlardan vitrin kartları, sınırsız (dönem bölümü de kullanır). */
export function toShowcaseProducts(
  rows: readonly PublishedRow[],
  platformOptions: readonly FilterOption[] = [],
): ShowcaseProduct[] {
  // Kimliği ya da adresi olmayan kart açılamaz, atlanır.
  const platformIndex = new Map(platformOptions.map(({ value }, idx) => [value, idx]));
  const platformLabels = new Map(platformOptions.map(({ value, label }) => [value, label]));
  return rows.flatMap((p) => {
    if (!p.id || !p.slug) return [];
    const rawCodes =
      Array.isArray(p.platforms) && p.platforms.length > 0
        ? p.platforms
        : p.platform
          ? [p.platform]
          : [];
    const platforms = [...new Set(rawCodes)]
      .filter((code) => platformLabels.has(code))
      .sort(
        (a, b) =>
          (platformIndex.get(a) ?? Number.MAX_SAFE_INTEGER) -
          (platformIndex.get(b) ?? Number.MAX_SAFE_INTEGER),
      )
      .map((code) => ({ code, label: platformLabels.get(code)! }));
    return [
      {
        id: p.id,
        slug: p.slug,
        name: p.name ?? "",
        summary: p.summary ?? "",
        category: p.category ?? "",
        // Değer kümesini tablodaki check kısıtı garanti eder; tipte string gelir.
        maturity: p.maturity as Maturity | null,
        ...(platforms.length > 0 ? { platforms } : {}),
      },
    ];
  });
}

const DICTIONARIES = {
  category: "categories",
  maturity: "maturity_levels",
  platform: "platforms",
  source: "sources",
  technology: "technologies",
} as const;

const DICTIONARY_KEYS = Object.keys(DICTIONARIES) as (keyof typeof DICTIONARIES)[];

export type ShowcaseDictionaries = {
  options: FilterOptions;
  /** Yayında ürün kimliği → dönem; dönemsiz ya da dönem adı çözülemeyen ürün haritada yoktur. */
  productPeriods: Map<string, ShowcasePeriod>;
};

/**
 * Filtre seçenekleri (AC-3.4.1-01). Değerler koda yazılmaz; ziyaretçiye açık marketplace sözlük
 * tablolarından, sözlükteki sırayla okunur. Adresteki değerler bu listeyle doğrulanır.
 *
 * Sprint seçenekleri sözlük değildir: `public_showcase_sprints` görünümü aktif ve geçmiş (başlamış)
 * sprintleri verir, `ortak.sprints`'i ziyaretçi okuyamaz. Sıra PO kararıdır (10 Ara): en yeni sprint
 * önce (`starts_on`), aynı gün başlayanlarda kimlik.
 *
 * Dönem seçenekleri (AC-6.4.1) `public_periods`'tan en yeni dönem önce gelir; yanında dönemdeki
 * Yayında ürün sayısı durur, ürünü olmayan dönem gösterilmez. Sayı `public_products`'taki Yayında
 * satırlardan hesaplanır (Tech Lead kararı: ayrı sayı kolonu yok; görünüm arşivliyi de döndürür,
 * o yüzden durum süzülür).
 *
 * Aynı satırlar Yayında ürünlerin dönem etiketini de verir (`productPeriods`, AC-6.3.3-01): vitrin
 * listesi yalnız Yayında ürün gösterdiği için etiket ayrı bir sıralı tur gerektirmez (AC-3.4.2-02,
 * TS-F3.4-012). `productPeriods` istemciye gönderilmez; `options` gönderilir.
 */
type CachedShowcaseDictionaries = {
  options: FilterOptions;
  productPeriods: [string, ShowcasePeriod][];
};

async function readShowcaseDictionariesCached(): Promise<CachedShowcaseDictionaries> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.dictionaries, SHOWCASE_TAGS.products);

  const supabase = await createPublicClient();
  const db = supabase.schema("marketplace");
  const [results, sprints, periodProducts, periods] = await Promise.all([
    Promise.all(
      DICTIONARY_KEYS.map((key) =>
        db.from(DICTIONARIES[key]).select("code, label").order("position"),
      ),
    ),
    db
      .from("public_showcase_sprints")
      .select("id, name")
      .order("starts_on", { ascending: false })
      .order("id", { ascending: false }),
    db
      .from("public_products")
      .select("id, period_id")
      .eq("status", "published")
      .not("period_id", "is", null),
    listPeriods(supabase),
  ]);

  const failed = [...results, sprints, periodProducts].find((r) => r.error);
  if (failed?.error) {
    console.error("[showcase] loadShowcaseDictionaries:", failed.error.message);
    throw new Error(failed.error.message);
  }
  // listPeriods hatayı kendisi loglar.
  if (!periods.ok) throw new Error(periods.error);

  const toOptions = (rows: { code: string; label: string }[] | null): FilterOption[] =>
    (rows ?? []).map((r) => ({ value: r.code, label: r.label }));
  const [category, maturity, platform, source, technology] = results.map((r) => toOptions(r.data));
  // Görünüm sütunları tipte boş olabilir görünür; kimliği ya da adı olmayan satır seçenek olamaz.
  const sprint = (sprints.data ?? []).flatMap((r) =>
    r.id === null || !r.name ? [] : [{ value: String(r.id), label: r.name }],
  );
  const counts = new Map<string, number>();
  for (const { period_id } of periodProducts.data ?? []) {
    if (period_id) counts.set(period_id, (counts.get(period_id) ?? 0) + 1);
  }
  const period = periods.data.flatMap(({ id, name }) => {
    const count = counts.get(id) ?? 0;
    return count > 0 ? [{ value: id, label: name, count }] : [];
  });

  // Etiket adı listProductPeriods'taki gibi kırpılır; adı boş kalan dönem etiketlenmez.
  const nameById = new Map<string, string>();
  for (const { id, name } of periods.data) {
    const trimmed = name.trim();
    if (trimmed) nameById.set(id, trimmed);
  }
  const productPeriods: [string, ShowcasePeriod][] = [];
  for (const { id, period_id } of periodProducts.data ?? []) {
    const name = period_id ? nameById.get(period_id) : undefined;
    if (id && period_id && name) productPeriods.push([id, { name }]);
  }

  return {
    options: { category, maturity, platform, source, technology, sprint, period },
    productPeriods,
  };
}

export async function loadShowcaseDictionaries(): Promise<Result<ShowcaseDictionaries>> {
  try {
    const cached = await readShowcaseDictionariesCached();
    return ok({ options: cached.options, productPeriods: new Map(cached.productPeriods) });
  } catch {
    return fail("Filtreler şu an yüklenemiyor.");
  }
}

async function readShowcaseCategoriesCached(): Promise<FilterOption[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.dictionaries);

  const supabase = await createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from(DICTIONARIES.category)
    .select("code, label")
    .order("position");

  if (error) {
    console.error("[showcase] listShowcaseCategories:", error.message);
    throw new Error(error.message);
  }
  return (data ?? []).map((r) => ({ value: r.code, label: r.label }));
}

/**
 * Üst menüdeki Kategoriler paneli (DESIGN.md · Kategori paneli): kategori sözlüğü, sözlükteki
 * sırayla. Ürün sayısı yoktur; sayılar ayrı bir sorgu gerektirir (T-096 kapsam dışı).
 */
export async function listShowcaseCategories(): Promise<Result<FilterOption[]>> {
  try {
    return ok(await readShowcaseCategoriesCached());
  } catch {
    return fail("Kategoriler şu an yüklenemiyor.");
  }
}

async function readPublicProductBySlugCached(slug: string): Promise<ProductLookup> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products, SHOWCASE_TAGS.productBySlug(slug));

  const supabase = await createPublicClient();
  const { data, error } = (await supabase
    .schema("marketplace")
    .from(VIEW)
    .select(DETAIL_COLUMNS)
    .eq("slug", slug)
    .maybeSingle()) as unknown as {
    data: PublicProductRow | null;
    error: { message: string } | null;
  };

  if (error) {
    console.error("[showcase] getPublicProductBySlug:", error.message);
    throw new Error(error.message);
  }
  if (!data?.id) return { kind: "not_found" };
  return toLookup(data as PublicProductRow); // maturity: yukarıdaki not
}

/**
 * Ürün detay: Yayında ve Arşivlendi ürünler açılır, diğer her durum 404'e gider (AC-3.1.1-04).
 * Durum kararı `toLookup`'tadır (lookup.ts). Sayfa ve `generateMetadata` (noindex) aynı isteği
 * paylaşır: `cache` bir istek içinde sorguyu tek sefere indirir.
 */
export const getPublicProductBySlug = cache(
  async (slug: string): Promise<Result<ProductLookup>> => {
    try {
      return ok(await readPublicProductBySlugCached(slug));
    } catch {
      return fail("Ürün yüklenemedi.");
    }
  },
);

async function readPublicGalleryCached(productId: string): Promise<ProductDetailImage[]> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products, SHOWCASE_TAGS.productById(productId));

  const supabase = await createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("storage_key, position")
    .eq("product_id", productId)
    .eq("kind", "gallery")
    .order("position", { ascending: true });

  if (error) {
    console.error("[showcase] listPublicGallery:", error.message);
    throw new Error(error.message);
  }

  const keys = data.flatMap(({ storage_key }) => (storage_key ? [storage_key] : []));
  const urls = await signStorageKeys(supabase, keys);
  // Görünümde satır kimliği yok; storage_key üründe benzersizdir ve anahtar olarak kullanılır.
  return keys.map((key) => ({ id: key, url: urls.get(key) ?? null }));
}

/**
 * Detay galerisi: kayıtlı sırayla galeri görselleri, kısa ömürlü imzalı URL ile (AC-3.1.1-02, AC-1.2.1-06).
 * Yalnızca `public_product_images` görünümünden okunur: görünüm yalnızca Yayında ve Arşivlendi,
 * silinmemiş ürünlerin canlı görsellerini döndürür. Durum kontrolü imzalamadan önce böylece yapılmış
 * olur (ADR v8 §4.3); onay bekleyen revizyon görseli görünümde yoktur, vitrinde görünmez (§4.4).
 * İmzası üretilemeyen görsel `url: null` döner ve bileşen onu çizmez.
 */
export async function listPublicGallery(productId: string): Promise<Result<ProductDetailImage[]>> {
  try {
    return ok(await readPublicGalleryCached(productId));
  } catch {
    return fail("Görseller şu an yüklenemiyor.");
  }
}

/** Paylaşım önizlemesinde dönen kapak görseli. */
export type CoverImage = { body: ArrayBuffer; contentType: string };

// Yükleme yalnızca bu biçimleri kabul eder (product-submission · processImage).
const COVER_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const COVER_FETCH_TIMEOUT_MS = 10_000;

/**
 * Paylaşım önizlemesi için onaylı kapak görselinin kendisi (AC-3.1.1-03). Çağıran ürünün Yayında ya da
 * Arşivlendi olduğunu `getPublicProductBySlug` ile kontrol etmiş olmalıdır.
 * Kapak `public_product_images` görünümünden okunur (revizyon görseli burada yoktur, §4.4). İmzalı
 * Storage adresi sunucuda kalır: görsel sunucuda çekilir ve baytları döner, adres dışarı verilmez.
 * Kapak yoksa ya da imzası üretilemiyorsa `null` döner.
 */
export async function getPublicCoverImage(productId: string): Promise<Result<CoverImage | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("storage_key")
    .eq("product_id", productId)
    .eq("kind", "cover")
    .order("position", { ascending: true })
    .limit(1);

  if (error) {
    console.error("[showcase] getPublicCoverImage:", error.message);
    return fail("Kapak görseli şu an yüklenemiyor.");
  }

  const key = data[0]?.storage_key;
  if (!key) return ok(null);
  const url = (await signStorageKeys(supabase, [key])).get(key);
  if (!url) return ok(null);

  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(COVER_FETCH_TIMEOUT_MS),
    });
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!response.ok || !COVER_CONTENT_TYPES.has(contentType)) {
      console.error("[showcase] getPublicCoverImage: yanıt", response.status, contentType);
      return fail("Kapak görseli şu an yüklenemiyor.");
    }
    return ok({ body: await response.arrayBuffer(), contentType });
  } catch (cause) {
    console.error(
      "[showcase] getPublicCoverImage:",
      cause instanceof Error ? cause.message : cause,
    );
    return fail("Kapak görseli şu an yüklenemiyor.");
  }
}

/**
 * Vitrin kartlarının kapakları (AC-3.3.1-02): bir sayfadaki ürünlerin kapakları tek sorguda okunur
 * ve tek çağrıda kısa ömürlü imzalı URL'ye çevrilir. Kapaklar `public_product_images`
 * görünümünden gelir: görünüm yalnızca Yayında ve Arşivlendi, silinmemiş ürünlerin canlı
 * görsellerini döndürür, imzadan önceki durum kontrolü böylece yapılmış olur (ADR v8 §4.3).
 * Onay bekleyen revizyon kapağı görünümde yoktur, kartta önceki onaylı kapak görünür (§4.4).
 *
 * Dönüş: verilen her ürün için bir kayıt. Kapağı olmayan ya da imzası üretilemeyen ürün `null`
 * döner; kart bunun için nötr yer tutucu çizer. Okuma hatası `fail` döner: çağıran listeyi
 * bozmadan bütün kapakları yer tutucuyla gösterebilir.
 */
async function readPublicCoverUrlsCached(
  ids: readonly string[],
  kind: "cover" | "logo" = "cover",
): Promise<[string, string | null][]> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  if (ids.length === 1) {
    cacheTag(SHOWCASE_TAGS.products, SHOWCASE_TAGS.productById(ids[0]));
  } else {
    cacheTag(SHOWCASE_TAGS.products);
  }

  const supabase = await createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("product_id, storage_key")
    .eq("kind", kind)
    .in("product_id", ids);

  if (error) {
    console.error("[showcase] listPublicCoverUrls:", error.message);
    throw new Error(error.message);
  }

  const covers = await signCovers(supabase, ids, toCoverKeys(data));
  return [...covers.entries()];
}

export async function listPublicCoverUrls(
  productIds: readonly string[],
  kind: "cover" | "logo" = "cover",
): Promise<Result<Map<string, string | null>>> {
  const ids = [...new Set(productIds)].sort();
  if (ids.length === 0) return ok(new Map());

  try {
    const cached = new Map(await readPublicCoverUrlsCached(ids, kind));
    const ordered = new Map<string, string | null>();
    for (const id of productIds) {
      ordered.set(id, cached.get(id) ?? null);
    }
    return ok(ordered);
  } catch {
    return fail("Kapak görselleri şu an yüklenemiyor.");
  }
}

/**
 * Ürün logoları (T-156): `listPublicCoverUrls` ile aynı görünüm, durum kontrolü ve imza; yalnız
 * `kind = 'logo'`. Logosu olmayan ürün `null` döner, çağıran ikonda kapağa düşer.
 */
export function listPublicLogoUrls(
  productIds: readonly string[],
): Promise<Result<Map<string, string | null>>> {
  return listPublicCoverUrls(productIds, "logo");
}

/**
 * Kart ve liste ikonları (T-156): logo varsa logo, yoksa verilen kapak. Logolar okunamazsa
 * kapaklar aynen döner (ikon bugünkü gibi kapaktan çizilir).
 */
export async function withLogoIcons(
  covers: ReadonlyMap<string, string | null>,
): Promise<Map<string, string | null>> {
  const logos = await listPublicLogoUrls([...covers.keys()]);
  const icons = new Map(covers);
  if (!logos.ok) return icons;
  for (const [id, logo] of logos.data) if (logo) icons.set(id, logo);
  return icons;
}

/** Ürün kimliği → kapağın `storage_key`'i (`public_product_images`, `kind = 'cover'`). */
export type CoverKeys = Map<string, string>;

/**
 * Ön okumada en fazla bu kadar kapak satırı istenir. Vitrin 200 ürüne kadar ölçülür
 * (AC-3.4.2-02); sınıra ulaşan sonuç eksik sayılır ve çağıran sayfa bazlı okumaya döner.
 */
export const COVER_PREFETCH_LIMIT = 500;

async function readPublishedCoverKeysCached(): Promise<
  { truncated: true } | { truncated: false; entries: [string, string][] }
> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products);

  const supabase = await createPublicClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("product_id, storage_key")
    .eq("kind", "cover")
    .limit(COVER_PREFETCH_LIMIT);

  if (error) {
    console.error("[showcase] listPublishedCoverKeys:", error.message);
    throw new Error(error.message);
  }
  if (data.length >= COVER_PREFETCH_LIMIT) return { truncated: true };
  return { truncated: false, entries: [...toCoverKeys(data).entries()] };
}

/**
 * Vitrin kapaklarının anahtarlarını ürün kimliğini beklemeden okur (AC-3.4.2-02, TS-F3.4-012):
 * liste sorgusuyla aynı anda başlar, liste dönünce yalnızca sayfadaki kapaklar imzalanır
 * (`signPublicCoverUrls`). Görünüm ve durum kontrolü `listPublicCoverUrls` ile aynıdır.
 * Anahtarlar istemciye gönderilmez.
 *
 * Okuma hatası ya da sınıra ulaşan sonuç `fail` döner: çağıran `listPublicCoverUrls`'e döner.
 */
export async function listPublishedCoverKeys(): Promise<Result<CoverKeys>> {
  try {
    const cached = await readPublishedCoverKeysCached();
    if (cached.truncated) return fail("Kapak ön okuması eksik kaldı.");
    return ok(new Map(cached.entries));
  } catch {
    return fail("Kapak görselleri şu an yüklenemiyor.");
  }
}

async function signPublicCoverUrlsCached(
  pairs: readonly [string, string][],
): Promise<[string, string | null][]> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products);

  const supabase = await createPublicClient();
  const urls = await signStorageKeys(
    supabase,
    pairs.map(([, key]) => key),
  );
  return pairs.map(([id, key]) => [id, urls.get(key) ?? null]);
}

/**
 * Ön okunan anahtarlardan sayfadaki ürünlerin kapaklarını tek çağrıda imzalar. Dönüş
 * `listPublicCoverUrls` ile aynıdır: verilen her ürün için bir kayıt, kapaksız ürün `null`.
 */
export async function signPublicCoverUrls(
  productIds: readonly string[],
  coverKeys: CoverKeys,
): Promise<Map<string, string | null>> {
  if (productIds.length === 0) return new Map();

  const pairs = [...new Set(productIds)].sort().flatMap((id): [string, string][] => {
    const key = coverKeys.get(id);
    return key ? [[id, key]] : [];
  });

  const signed = pairs.length > 0 ? new Map(await signPublicCoverUrlsCached(pairs)) : new Map();
  const covers = new Map<string, string | null>();
  for (const id of productIds) {
    covers.set(id, signed.get(id) ?? null);
  }
  return covers;
}

function toCoverKeys(
  rows: readonly { product_id: string | null; storage_key: string | null }[],
): CoverKeys {
  // Üründe tek kapak vardır (veritabanında benzersiz indeks); yine de ilk kayıt esas alınır.
  const keys: CoverKeys = new Map();
  for (const { product_id, storage_key } of rows) {
    if (product_id && storage_key && !keys.has(product_id)) keys.set(product_id, storage_key);
  }
  return keys;
}

async function signCovers(
  supabase: ReturnType<typeof createPublicClient>,
  productIds: readonly string[],
  coverKeys: CoverKeys,
): Promise<Map<string, string | null>> {
  const covers = new Map<string, string | null>(productIds.map((id) => [id, null]));
  const keyByProduct = new Map<string, string>();
  for (const id of covers.keys()) {
    const key = coverKeys.get(id);
    if (key) keyByProduct.set(id, key);
  }
  const urls = await signStorageKeys(supabase, [...keyByProduct.values()]);
  for (const [productId, key] of keyByProduct) covers.set(productId, urls.get(key) ?? null);
  return covers;
}

/**
 * Detayda gösterilen sözlük etiketleri. Bulunamayan platform ve partner `null` döner, satırı
 * çizilmez; kategori bulunamazsa çağıran kodu gösterir.
 */
export type ProductLabels = {
  category: string | null;
  platforms: string[];
  partner: string | null;
};

async function readProductLabelsCached(
  category: string | null,
  platforms: readonly string[],
  partnerId: string | null,
): Promise<ProductLabels> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.dictionaries);

  const supabase = await createPublicClient();
  const db = supabase.schema("marketplace");

  const [categoryResult, platformResult, partnerResult] = await Promise.all([
    category
      ? db.from("categories").select("label").eq("code", category).maybeSingle()
      : Promise.resolve(null),
    platforms.length > 0
      ? db.from("platforms").select("code, label").order("position")
      : Promise.resolve(null),
    partnerId
      ? db.from("partners").select("name").eq("id", partnerId).maybeSingle()
      : Promise.resolve(null),
  ]);

  if (categoryResult?.error) {
    console.error("[showcase] getProductLabels category:", categoryResult.error.message);
  }
  if (platformResult?.error) {
    console.error("[showcase] getProductLabels platform:", platformResult.error.message);
  }
  if (partnerResult?.error) {
    console.error("[showcase] getProductLabels partner:", partnerResult.error.message);
  }
  if (categoryResult?.error || platformResult?.error || partnerResult?.error) {
    throw new Error("Sözlük etiketleri okunamadı.");
  }

  const selected = new Set(platforms);
  const platformLabels = (platformResult?.data ?? []).flatMap(({ code, label }) => {
    const clean = label.trim();
    return selected.has(code) && clean ? [clean] : [];
  });

  return {
    category: categoryResult?.data?.label?.trim() || null,
    platforms: platformLabels,
    partner: partnerResult?.data?.name ?? null,
  };
}

/**
 * Kategori ve platform etiketleri ile partner adı sözlüklerden okunur (üçü de ziyaretçiye açık).
 * Kategori iç kodla değil okunur adla gösterilir (AC-3.1.1-02, TS-F3.1-004). Platformlar sözlük
 * `position` sırasıyla döner (T-001). Sözlük okunamazsa detay bozulmaz: hata loglanır.
 */
export async function getProductLabels(
  category: string | null,
  platforms: readonly string[],
  partnerId: string | null,
): Promise<ProductLabels> {
  try {
    return await readProductLabelsCached(category, [...platforms].sort(), partnerId);
  } catch {
    return { category: null, platforms: [], partner: null };
  }
}

async function readPublicProductTechnologiesCached(productId: string): Promise<string[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(
    SHOWCASE_TAGS.products,
    SHOWCASE_TAGS.productById(productId),
    SHOWCASE_TAGS.dictionaries,
  );

  const supabase = await createPublicClient();
  const db = supabase.schema("marketplace");
  const [codes, dictionary] = await Promise.all([
    db.from("public_product_technologies").select("technology_code").eq("product_id", productId),
    db.from("technologies").select("code, label").order("position"),
  ]);

  if (codes.error || dictionary.error) {
    const message = (codes.error ?? dictionary.error)?.message;
    console.error("[showcase] listPublicProductTechnologies:", message);
    throw new Error(message);
  }

  const selected = new Set(codes.data.map(({ technology_code }) => technology_code));
  return dictionary.data.flatMap(({ code, label }) => {
    const clean = label.trim();
    return selected.has(code) && clean ? [clean] : [];
  });
}

/**
 * Teknoloji etiketleri (AC-3.1.1-02, TS-F3.1-004): ürünün teknoloji kodları
 * `public_product_technologies` görünümünden okunur (yalnızca Yayında ve Arşivlendi ürünler),
 * görünen adlar `technologies` sözlüğünden, sözlükteki sırayla gelir. Sözlükte olmayan kod
 * gösterilmez. İç kod ziyaretçiye gösterilmediği için sözlük okunamazsa da hata döner.
 */
export async function listPublicProductTechnologies(productId: string): Promise<Result<string[]>> {
  try {
    return ok(await readPublicProductTechnologiesCached(productId));
  } catch {
    return fail("Teknoloji etiketleri şu an yüklenemiyor.");
  }
}

const isLinkType = (value: string): value is LinkType =>
  (LINK_TYPES as readonly string[]).includes(value);

async function readPublicProductLinksCached(productId: string): Promise<ShowcaseLink[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(
    SHOWCASE_TAGS.products,
    SHOWCASE_TAGS.productById(productId),
    SHOWCASE_TAGS.dictionaries,
  );

  const supabase = await createPublicClient();
  const db = supabase.schema("marketplace");
  const [links, types] = await Promise.all([
    db
      .from("public_product_links")
      .select("link_type, title, url")
      .eq("product_id", productId)
      .order("link_type"),
    db.from("link_types").select("code, label").order("position"),
  ]);

  if (links.error) {
    console.error("[showcase] listPublicProductLinks:", links.error.message);
    throw new Error(links.error.message);
  }
  if (types.error) {
    console.error("[showcase] listPublicProductLinks link_types:", types.error.message);
  }
  const labels = new Map((types.data ?? []).map(({ code, label }) => [code, label.trim()]));

  return links.data
    .flatMap(({ link_type, title, url }) => {
      const cleanTitle = title?.trim();
      if (!link_type || !isLinkType(link_type) || !cleanTitle || !url) return [];
      const checked = checkHttpsUrl(url);
      if (!checked.ok) return [];
      const label = labels.get(link_type) || cleanTitle;
      return [{ link_type, label, title: cleanTitle, url: checked.url }];
    })
    .sort((a, b) => LINK_TYPES.indexOf(a.link_type) - LINK_TYPES.indexOf(b.link_type));
}

/**
 * Herkese açık bağlantılar (AC-3.2.1-01, AC-3.2.1-04). Kontrol sonucu ve zamanı görünümde yer almaz.
 * Yalnızca bilinen türde, başlıklı ve geçerli https adresli bağlantı döner (kural:
 * `@/shared/product-rules/links`); bozuk ya da boş bağlantı hiç gösterilmez. Sıra `LINK_TYPES`'tır.
 * Buton etiketi `link_types` sözlüğündendir; sözlük okunamazsa detay bozulmaz, başlık etiket olur.
 */
export async function listPublicProductLinks(productId: string): Promise<Result<ShowcaseLink[]>> {
  try {
    return ok(await readPublicProductLinksCached(productId));
  } catch {
    return fail("Bağlantılar şu an yüklenemiyor.");
  }
}

/**
 * Ürün ekibi (AC-3.2.1-03, T-090 · AC-6.2.3-03, T-114 · AC-7.1.4): yalnızca `public_product_members`
 * görünümünden okunur. Profil gizlenemez (T-150): hesaplı her üyede `name` ve `surname` dolu gelir;
 * `profile_user_id` ve `avatar_url` yalnız hesabı etkin üyede dolu, pasif üye bağlantısız ve baş
 * harfli kalır. Pasif hesabı görünüm uygular (#282); uygulamada ayrıca süzülmez.
 *
 * Hesabı etkin üyenin adı profil sayfasına bağlanır (`profile_href`). Fotoğrafı ziyaretçi adına
 * imzalanır (`signAvatarKeys`, #283); imza alınamazsa baş harfler çizilir. Önizleme kartının başlığı
 * (headline) `public_profiles`'tan yalnız bu üyeler için okunur; okunamazsa kart başlıksız açılır.
 * Hesapsız üyede ad yalnız T-090 izni açıksa `display_name`'den gelir, bağlantısı yoktur.
 */
type PublicMemberRow = Pick<
  Database["marketplace"]["Views"]["public_product_members"]["Row"],
  "role_label" | "display_name" | "profile_user_id" | "name" | "surname" | "avatar_url"
>;

const MEMBER_COLUMNS = "role_label, display_name, profile_user_id, name, surname, avatar_url";

/** Profili açık üyenin ad-soyadı, yoksa hesapsız üyenin izinli adı; ikisi de yoksa `null`. */
function memberName({ name, surname, display_name }: PublicMemberRow): string | null {
  const fullName = [name, surname]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return fullName || display_name?.trim() || null;
}

async function readPublicProductMembersCached(productId: string): Promise<ProductDetailMember[]> {
  "use cache";
  cacheLife(SIGNED_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products, SHOWCASE_TAGS.productById(productId));

  const supabase = await createPublicClient();
  const db = supabase.schema("marketplace");
  const { data, error } = await db
    .from("public_product_members")
    .select(MEMBER_COLUMNS)
    .eq("product_id", productId)
    .order("role_label", { nullsFirst: false });

  if (error) {
    console.error("[showcase] listPublicProductMembers:", error.message);
    throw new Error(error.message);
  }

  const rows: PublicMemberRow[] = data ?? [];
  const linked = rows.filter((row) => row.profile_user_id);
  const profile_ids = [...new Set(linked.map((row) => row.profile_user_id as string))];
  const [headlines_res, photos] = await Promise.all([
    profile_ids.length > 0
      ? db.from("public_profiles").select("user_id, headline").in("user_id", profile_ids)
      : Promise.resolve({ data: [], error: null }),
    signAvatarKeys(
      supabase,
      linked.flatMap((row) => (row.avatar_url ? [row.avatar_url] : [])),
    ),
  ]);
  // Başlık süstür: okunamazsa kart başlıksız açılır, hata loglanır.
  if (headlines_res.error) {
    console.error("[showcase] public_profiles headline:", headlines_res.error.message);
  }
  const headlines = new Map(
    (headlines_res.data ?? []).flatMap(({ user_id, headline }) =>
      user_id && headline?.trim() ? [[user_id, headline.trim()] as const] : [],
    ),
  );

  return rows.map((row) => ({
    ...(row.profile_user_id
      ? {
          user_id: row.profile_user_id,
          profile_href: participantProfilePath(row.profile_user_id),
          photo_url: row.avatar_url ? (photos.get(row.avatar_url) ?? null) : null,
          headline: headlines.get(row.profile_user_id) ?? null,
        }
      : {}),
    name: memberName(row),
    project_role_label: row.role_label?.trim() || null,
  }));
}

export async function listPublicProductMembers(
  productId: string,
): Promise<Result<ProductDetailMember[]>> {
  try {
    return ok(await readPublicProductMembersCached(productId));
  } catch {
    return fail("Ürün ekibi şu an yüklenemiyor.");
  }
}

/** Ürün detayındaki ekip: ad ve ekip sayfasının adresi. */
export type ProductTeam = { name: string; slug: string | null };

async function readPublicSprintNameCached(productId: string): Promise<string | null> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(
    SHOWCASE_TAGS.products,
    SHOWCASE_TAGS.productById(productId),
    SHOWCASE_TAGS.dictionaries,
  );

  const supabase = await createPublicClient();
  const db = supabase.schema("marketplace");
  const { data: product, error } = await db
    .from("public_products")
    .select("source, sprint_id")
    .eq("id", productId)
    .maybeSingle();

  if (error) {
    console.error("[showcase] getPublicSprintName product:", error.message);
    throw new Error(error.message);
  }
  const sprintId = product?.sprint_id ?? null;
  if (product?.source !== "sprint_case" || sprintId === null) return null;

  const sprints = await db
    .from("public_showcase_sprints")
    .select("id, name, starts_on, ends_on")
    .order("starts_on", { ascending: false })
    .order("id", { ascending: false });

  if (sprints.error) {
    console.error("[showcase] getPublicSprintName sprints:", sprints.error.message);
    throw new Error(sprints.error.message);
  }
  // Görünüm sütunları tipte boş olabilir görünür; kimliği ya da adı olmayan satır etiket olamaz.
  const rows: SprintRow[] = (sprints.data ?? []).flatMap((row) =>
    row.id === null || !row.name?.trim()
      ? []
      : [
          {
            id: row.id,
            name: row.name.trim(),
            iteration_name: null,
            starts_on: row.starts_on ?? "",
            ends_on: row.ends_on ?? "",
          },
        ],
  );
  return withSprintLabels(rows).find((sprint) => sprint.id === sprintId)?.label ?? null;
}

/**
 * Detaydaki sprint satırı (AC-3.1.1-02; PO notu, 16 Ara): yalnız kaynağı `sprint_case` olan üründe
 * gösterilir (PO kararı, 8 Ara). Kaynak ve sprint kimliği `public_products`'tan, sprint adı
 * `public_showcase_sprints`'ten okunur; ziyaretçi `ortak.sprints`'i okuyamaz. Etiket form, kuyruk ve
 * önizlemeyle aynı kuralla (`shared/sprints` · `withSprintLabels`) başlamış sprintlerin tamamı üzerinden
 * üretilir. Görünümde iterasyon adı olmadığı için aynı adlı sprintlerde yalnız ad görünür.
 * Okunamazsa ya da sprint listede yoksa `null` döner, satır çizilmez; hata loglanır.
 */
export async function getPublicSprintName(productId: string): Promise<string | null> {
  try {
    return await readPublicSprintNameCached(productId);
  } catch {
    return null;
  }
}

async function readPublicProductTeamCached(productId: string): Promise<ProductTeam | null> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.products, SHOWCASE_TAGS.productById(productId));

  const supabase = await createPublicClient();
  const { data, error } = await team_schema(supabase)
    .from("public_products")
    .select("team_name, team_slug")
    .eq("id", productId)
    .maybeSingle();

  if (error) {
    console.error("[showcase] getPublicProductTeam:", error.message);
    throw new Error(error.message);
  }
  const name = data?.team_name?.trim();
  return name ? { name, slug: data?.team_slug ?? null } : null;
}

/**
 * Vitrinde geliştiren ekip (T-088 · AC-6.2.1-02; bağlantı T-118 · AC-7.3.1-04): yalnızca
 * `public_products.team_name` ve `team_slug` görünüm kolonlarından okunur; `marketplace.teams`
 * tablosu `anon`'a açılmaz. Ekip satırı süstür: okunamazsa loglanır, `null` döner, detay bozulmaz.
 */
export async function getPublicProductTeam(productId: string): Promise<ProductTeam | null> {
  try {
    return await readPublicProductTeamCached(productId);
  } catch {
    return null;
  }
}

const PUBLIC_PROFILE_SEARCH_COLUMNS = "user_id, name, surname, headline, avatar_url" as const;
/** Yeni migration olmadan Türkçe İ/i, I/ı ve tam ad eşleşmesi için okunan üst sınır. */
const PUBLIC_PROFILE_FETCH_LIMIT = 500;

/**
 * Herkese açık kişi (katılımcı profili) araması: yalnızca `marketplace.public_profiles` görünümünü
 * ziyaretçinin oturumuyla (RLS altında) okur. Görünüm pasif hesapları ve vitrine açık ürünü olmayan
 * kişileri veritabanında süzer; e-posta ve telefon görünümde yoktur. Türkçe `İ/i`, `I/ı` ve ad-soyad
 * eşleşmesi sunucuda yapılır, yalnızca eşleşen kişilerin profil fotoğrafları imzalanır.
 */
export async function searchPublicProfiles(
  rawQuery: string,
  limit = SHOWCASE_PEOPLE_LIMIT,
): Promise<Result<ShowcasePerson[]>> {
  const query = normalizeSearch(rawQuery);
  if (!query || limit <= 0) return ok([]);

  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_profiles")
    .select(PUBLIC_PROFILE_SEARCH_COLUMNS)
    .order("name", { ascending: true })
    .order("surname", { ascending: true })
    .limit(PUBLIC_PROFILE_FETCH_LIMIT);

  if (error) {
    console.error("[showcase] searchPublicProfiles:", error.message);
    return fail("Kişiler şu an yüklenemiyor.");
  }

  const matched = filterAndRankPeople(data ?? [], query, limit);
  if (matched.length === 0) return ok([]);

  const avatarKeys = matched.flatMap((person) => (person.avatar_url ? [person.avatar_url] : []));
  const photos = await signAvatarKeys(supabase, avatarKeys);

  return ok(
    matched.map((person) => ({
      user_id: person.user_id,
      name: person.name,
      headline: person.headline,
      photo_url: person.avatar_url ? (photos.get(person.avatar_url) ?? null) : null,
      profile_href: person.profile_href,
    })),
  );
}
