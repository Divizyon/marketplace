import type { FilterKey, FilterOptions, ShowcaseQuery, SortKey } from "./types";

/**
 * Vitrin arama, filtre ve sıralama durumu sayfa adresinde tutulur (AC-3.4.1-03, AC-3.4.2-03). Saf
 * modüldür: hem sunucu bileşeni hem istemci formu kullanır. Parametre adları sözlük alan adlarıdır,
 * arama metni `q`'dur, sayfa numarası `page`'dir.
 *
 * Teknoloji filtresi (T-061) çoklu seçimlidir; değerleri `technologies` sözlüğünün kodlarıdır.
 * Sprint filtresi (T-061) çoklu seçimlidir; değerleri sprint kimlikleridir (`public_showcase_sprints`).
 * PO kararı (10 Ara): yalnızca kaynağı Sprint case olan ürünler eşleşir; bu kural veritabanı
 * fonksiyonundadır (`list_public_products` · `p_sprints`). Filtre kaynak seçiminden bağımsız görünür.
 *
 * Dönem anahtarı (`period`, değerleri `public_periods.id`) seçim tipinde kalır, ama vitrin artık adresteki
 * `period`'u okumaz: dönemler ana listede alt alta bölümlerdir (21 Ara kararı; eski `/?period=<id>`
 * bağlantısı vitrini normal açar). Bkz. grid-actions · load_showcase_grid.
 */
export const FILTER_KEYS = [
  "category",
  "maturity",
  "platform",
  "source",
  "technology",
  "sprint",
  "period",
] as const;

export const FILTER_LABELS: Record<FilterKey, string> = {
  category: "Kategori",
  maturity: "Olgunluk Seviyesi",
  platform: "Platform",
  source: "Kaynak",
  technology: "Teknoloji",
  sprint: "Sprint",
  period: "Dönem",
};

/** Filtre grubunun altında gösterilen açıklama. */
export const FILTER_HINTS: Partial<Record<FilterKey, string>> = {
  sprint: "Yalnızca kaynağı Sprint case olan ürünler listelenir.",
};

export const SORT_LABELS: Record<SortKey, string> = {
  newest: "En Yeni",
  updated: "Son Güncellenen",
  name: "Ada Göre (A–Z)",
};

export const DEFAULT_SORT: SortKey = "newest";

export const SORT_PARAM = "sort";

export const SEARCH_PARAM = "q";

/** Sayfa numarası parametresi. 1'den başlar; 1. sayfa adrese yazılmaz. */
export const PAGE_PARAM = "page";

/** Arama metni üst sınırı (karakter). Veritabanı fonksiyonu da aynı sınırı uygular. */
export const SEARCH_MAX_LENGTH = 100;

type RawParams = { [key: string]: string | string[] | undefined };

function all(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function isSortKey(value: string | undefined): value is SortKey {
  return value !== undefined && Object.hasOwn(SORT_LABELS, value);
}

/**
 * Sayfa numarasını okur: yalnızca rakamlardan oluşan, 1 ya da daha büyük güvenli tamsayı geçerlidir.
 * Eksik, sayı olmayan, ondalıklı, sıfır veya negatif değer 1. sayfa sayılır.
 */
function parsePage(value: string | undefined): number {
  if (value === undefined || !/^\d+$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

/**
 * Arama metnini sadeleştirir: boşluklar teke iner, baş ve sondaki boşluk atılır, en fazla
 * SEARCH_MAX_LENGTH karakter kalır. Sınır harf (kod noktası) sayısıdır, Postgres `char_length` ile aynı.
 * Büyük/küçük harf ve Türkçe İ/i, I/ı eşleşmesi veritabanındadır (`marketplace.search_normalize`).
 */
export function normalizeSearch(value: string | undefined): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, SEARCH_MAX_LENGTH).join("").trim();
}

/**
 * Adresten arama, filtre ve sıralama okur. Filtre değerleri sözlük kodlarıyla doğrulanır: bilinmeyen
 * kod ve tekrar sessizce atılır, sıra sözlükteki sıradır (aynı seçim hep aynı adresi üretir). Geçersiz
 * sıralama varsayılana düşer. Arama metni sadeleştirilir, ilk `q` değeri geçerlidir. Geçersiz sayfa
 * 1. sayfa sayılır, ilk `page` değeri geçerlidir.
 */
export function parseShowcaseQuery(raw: RawParams, options: FilterOptions): ShowcaseQuery {
  return parseWith(raw, (key) => {
    const wanted = new Set(all(raw[key]));
    return options[key].map((o) => o.value).filter((code) => wanted.has(code));
  });
}

/** Sözlük doğrulaması olmadan okunacak en fazla filtre değeri (filtre başına) ve değer uzunluğu. */
const UNCHECKED_MAX_VALUES = 50;
const UNCHECKED_MAX_CODE_LENGTH = 64;

/** Sprint kimliği: pozitif tamsayı. Sınır, JavaScript'te kayıpsız taşınan sayı aralığıdır. */
const SPRINT_ID = /^[1-9]\d{0,14}$/;

/** Dönem kimliği: uuid. Biçimi bozuk değer sorguya gitmez (veritabanı `uuid[]` bekler). */
const PERIOD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sözlüksüz okumada biçimi denetlenen filtreler. */
const UNCHECKED_FORMATS: Partial<Record<FilterKey, RegExp>> = {
  sprint: SPRINT_ID,
  period: PERIOD_ID,
};

/**
 * Filtre sözlükleri gelmeden okunan seçim (AC-3.4.2-02 · hız): liste sorgusu sözlüklerle aynı anda
 * başlasın diye. Değerler sözlükle doğrulanmaz, yalnızca tekrarları atılır. Sonuç yalnızca
 * parseShowcaseQuery ile aynı seçimi verdiği doğrulanırsa kullanılır (sameFilters). Çok sayıda ya da
 * uzun değer içeren adres için `null` döner: çağıran sözlüğü bekleyip doğrulanmış seçimle sorgular.
 */
export function parseUncheckedShowcaseQuery(raw: RawParams): ShowcaseQuery | null {
  let tooLarge = false;
  const query = parseWith(raw, (key) => {
    const unique = [...new Set(all(raw[key]))];
    // Sprint kimliği sayıya, dönem kimliği uuid'ye çevrilip gönderilir: biçimi bozuk değer sorguya
    // gitmez. Doğrulanmış seçimde de listede olmadığı için atılır, iki seçim yine aynı kalır.
    const format = UNCHECKED_FORMATS[key];
    const codes = format ? unique.filter((code) => format.test(code)) : unique;
    if (
      codes.length > UNCHECKED_MAX_VALUES ||
      codes.some((code) => code.length > UNCHECKED_MAX_CODE_LENGTH)
    ) {
      tooLarge = true;
    }
    return codes;
  });
  return tooLarge ? null : query;
}

/** İki seçimde her filtre aynı değer kümesini mi taşıyor (sıra önemsiz). */
export function sameFilters(a: ShowcaseQuery, b: ShowcaseQuery): boolean {
  return FILTER_KEYS.every((key) => {
    const left = new Set(a[key]);
    const right = new Set(b[key]);
    return left.size === right.size && [...left].every((code) => right.has(code));
  });
}

function parseWith(raw: RawParams, pick: (key: FilterKey) => string[]): ShowcaseQuery {
  const sort = all(raw[SORT_PARAM])[0];
  return {
    q: normalizeSearch(all(raw[SEARCH_PARAM])[0]),
    category: pick("category"),
    maturity: pick("maturity"),
    platform: pick("platform"),
    source: pick("source"),
    technology: pick("technology"),
    sprint: pick("sprint"),
    period: pick("period"),
    sort: isSortKey(sort) ? sort : DEFAULT_SORT,
    page: parsePage(all(raw[PAGE_PARAM])[0]),
  };
}

/**
 * Vitrin ana listesi dönem bölümleriyle mi çizilir: arama yoksa ve tek kategori sayfası değilse. Arama
 * sonuçları ve kategori sayfası (`?category=<tek kod>`) sayfalı kalır (21 Ara kararı).
 */
export function isPeriodSectionMode(query: Pick<ShowcaseQuery, "q" | "category">): boolean {
  return query.q === "" && query.category.length !== 1;
}

export function hasActiveFilters(query: ShowcaseQuery): boolean {
  return FILTER_KEYS.some((key) => query[key].length > 0);
}

/** Vitrin adresi. Boş arama, varsayılan sıralama ve 1. sayfa adrese yazılmaz. */
export function showcaseHref(query: ShowcaseQuery): string {
  const q = new URLSearchParams();
  if (query.q) q.set(SEARCH_PARAM, query.q);
  for (const key of FILTER_KEYS) for (const code of query[key]) q.append(key, code);
  if (query.sort !== DEFAULT_SORT) q.set(SORT_PARAM, query.sort);
  if (query.page > 1) q.set(PAGE_PARAM, String(query.page));
  const s = q.toString();
  return s ? `/?${s}` : "/";
}

/** Aynı arama, filtre ve sıralamayla verilen sayfanın adresi (Önceki / Sonraki, AC-3.3.1-01). */
export function pageHref(query: ShowcaseQuery, page: number): string {
  return showcaseHref({ ...query, page });
}

// Seçim değişen adreslerde sayfa 1'e döner: önceki sayfa numarası yeni sonuç kümesinde anlamsızdır.

/** Tek bir filtre değerini kaldıran adres (AC-3.4.1-02). */
export function withoutFilter(query: ShowcaseQuery, key: FilterKey, code: string): string {
  return showcaseHref({ ...query, [key]: query[key].filter((c) => c !== code), page: 1 });
}

/** "Filtreleri Temizle": tüm filtreler kalkar; arama ve sıralama tercihi korunur. */
export function withoutAllFilters(query: ShowcaseQuery): string {
  return showcaseHref({
    ...query,
    category: [],
    maturity: [],
    platform: [],
    source: [],
    technology: [],
    sprint: [],
    period: [],
    page: 1,
  });
}

/** Arama etiketini kaldıran adres: filtreler ve sıralama korunur. */
export function withoutSearch(query: ShowcaseQuery): string {
  return showcaseHref({ ...query, q: "", page: 1 });
}

/** "Aramayı ve Filtreleri Sıfırla" (AC-3.4.2-02): arama ve filtreler kalkar, sıralama korunur. */
export function withoutSearchAndFilters(query: ShowcaseQuery): string {
  return showcaseHref({
    q: "",
    category: [],
    maturity: [],
    platform: [],
    source: [],
    technology: [],
    sprint: [],
    period: [],
    sort: query.sort,
    page: 1,
  });
}

/** Arama dışındaki seçimlerin adresi: form bu değişince yeniden kurulur, yazarken kurulmaz. */
export function selectionKey(query: ShowcaseQuery): string {
  return withoutSearch(query);
}
