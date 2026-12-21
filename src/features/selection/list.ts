/**
 * Seçki listesinin arama, filtre ve sayfa durumu (T-067 · AC-4.1.4-01…03). Vitrindeki gibi sayfa
 * adresinde tutulur (features/showcase/filters.ts kalıbı): liste bağlantısı paylaşılabilir, geri tuşu
 * önceki seçime döner. Saf modüldür: sunucu sayfası ve bileşenler aynı kuralı kullanır.
 *
 * Parametreler `marketplace.list_selections` (divizyon-veri #220) imzasıyla birebirdir:
 * - `status` (çoklu) → `p_statuses`. Boşsa Arşiv hariç tüm durumlar döner; `archived` yalnız açıkça
 *   seçilirse gelir (AC-4.1.4-02). Fonksiyon da aynı kuralı uygular.
 * - `from` / `to` → `p_from` / `p_to`: etkinlik tarihi aralığı, sınır günleri dahil.
 * - `q` → `p_q`: başlık araması. Harf dönüştürülmeden gönderilir; İ/i, I/ı eşleşmesi veritabanındadır
 *   (`marketplace.search_normalize`, T-065 ile aynı yaklaşım).
 * - `page` → `p_offset` / `p_limit`: sayfa başına 5, bir fazla satır istenir (`pageRange`).
 */
import { isValidDate } from "./schemas";
import { SELECTION_STATUS_LABELS, type SelectionStatus } from "./types";

/** Seçki listesinin adresi; seçki bölümünün giriş sayfası. */
export const SELECTION_LIST_PATH = "/review/selections";

/** Sayfa başına seçki (CU-z8r3fee69f: inceleme panelinde tüm listeler 5'erli sayfalanır). */
export const SELECTION_PAGE_SIZE = 5;

/** Başlık araması üst sınırı (karakter); `list_selections` da aynı sınırı uygular (`query_length`). */
export const SELECTION_SEARCH_MAX_LENGTH = 100;

export const STATUS_PARAM = "status";
export const FROM_PARAM = "from";
export const TO_PARAM = "to";
export const SEARCH_PARAM = "q";
/** 1'den başlar; 1. sayfa adrese yazılmaz. */
export const PAGE_PARAM = "page";

/** Durum filtresinin sırası: etiket sırası (Taslak, Yayında, Kapalı, Arşiv). */
export const SELECTION_STATUSES = Object.keys(SELECTION_STATUS_LABELS) as SelectionStatus[];

export type SelectionListQuery = {
  /** Seçili durumlar, `SELECTION_STATUSES` sırasıyla; boşsa Arşiv hariç hepsi. */
  statuses: SelectionStatus[];
  /** Etkinlik tarihi aralığının başı, `YYYY-MM-DD`; yoksa `null`. */
  from: string | null;
  /** Etkinlik tarihi aralığının sonu, `YYYY-MM-DD`; yoksa `null`. */
  to: string | null;
  q: string;
  page: number;
};

type RawParams = { [key: string]: string | string[] | undefined };

function all(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function isSelectionStatus(value: string): value is SelectionStatus {
  return Object.hasOwn(SELECTION_STATUS_LABELS, value);
}

/** Yalnızca rakamlardan oluşan, 1 ya da daha büyük güvenli tamsayı; değilse 1. sayfa. */
function parsePage(value: string | undefined): number {
  if (value === undefined || !/^\d+$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

function parseDate(value: string | undefined): string | null {
  const text = value?.trim() ?? "";
  return isValidDate(text) ? text : null;
}

/**
 * Arama metnini sadeleştirir: boşluklar teke iner, baş ve son boşluk atılır, en fazla 100 karakter
 * (kod noktası, Postgres `char_length` ile aynı). Büyük/küçük harf burada değiştirilmez.
 */
export function normalizeSelectionSearch(value: string | undefined): string {
  const text = (value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, SELECTION_SEARCH_MAX_LENGTH).join("").trim();
}

/**
 * Adresten filtre, arama ve sayfa okur. Bilinmeyen durum kodu ve tekrar sessizce atılır, geçersiz
 * tarih yok sayılır, geçersiz sayfa 1. sayfa sayılır; tek değerli parametrelerde ilk değer geçerlidir.
 */
export function parseSelectionListQuery(raw: RawParams): SelectionListQuery {
  const wanted = new Set(all(raw[STATUS_PARAM]).filter(isSelectionStatus));
  return {
    statuses: SELECTION_STATUSES.filter((status) => wanted.has(status)),
    from: parseDate(all(raw[FROM_PARAM])[0]),
    to: parseDate(all(raw[TO_PARAM])[0]),
    q: normalizeSelectionSearch(all(raw[SEARCH_PARAM])[0]),
    page: parsePage(all(raw[PAGE_PARAM])[0]),
  };
}

export const REVERSED_RANGE_ERROR = "Başlangıç tarihi bitiş tarihinden sonra olamaz.";

/** Başlangıç bitişten sonra mı? Bu durumda aralık uygulanmaz, formda uyarı gösterilir. */
export function isReversedRange(query: SelectionListQuery): boolean {
  return query.from !== null && query.to !== null && query.from > query.to;
}

/** Sorguya gidecek tarih aralığı: ters aralık uygulanmaz (iki uç da `null`). */
export function effectiveRange(query: SelectionListQuery): {
  from: string | null;
  to: string | null;
} {
  if (isReversedRange(query)) return { from: null, to: null };
  return { from: query.from, to: query.to };
}

/** Durum, tarih ya da arama seçili mi (AC-4.1.4-03: aktif filtreler ve temizleme)? */
export function hasActiveSelectionFilters(query: SelectionListQuery): boolean {
  return query.statuses.length > 0 || query.from !== null || query.to !== null || query.q !== "";
}

/** Listenin adresi. Boş değerler ve 1. sayfa adrese yazılmaz; durumlar hep aynı sırada yazılır. */
export function selectionListHref(query: SelectionListQuery): string {
  const params = new URLSearchParams();
  for (const status of query.statuses) params.append(STATUS_PARAM, status);
  if (query.from) params.set(FROM_PARAM, query.from);
  if (query.to) params.set(TO_PARAM, query.to);
  if (query.q) params.set(SEARCH_PARAM, query.q);
  if (query.page > 1) params.set(PAGE_PARAM, String(query.page));
  const text = params.toString();
  return text ? `${SELECTION_LIST_PATH}?${text}` : SELECTION_LIST_PATH;
}

/** Aynı filtrelerle verilen sayfanın adresi (Önceki / Sonraki). */
export function selectionPageHref(query: SelectionListQuery, page: number): string {
  return selectionListHref({ ...query, page });
}

// Seçim değişen adreslerde sayfa 1'e döner: önceki sayfa numarası yeni sonuç kümesinde anlamsızdır.

export function withoutStatus(query: SelectionListQuery, status: SelectionStatus): string {
  return selectionListHref({
    ...query,
    statuses: query.statuses.filter((s) => s !== status),
    page: 1,
  });
}

export function withoutFrom(query: SelectionListQuery): string {
  return selectionListHref({ ...query, from: null, page: 1 });
}

export function withoutTo(query: SelectionListQuery): string {
  return selectionListHref({ ...query, to: null, page: 1 });
}

export function withoutSearch(query: SelectionListQuery): string {
  return selectionListHref({ ...query, q: "", page: 1 });
}

/** "Filtreleri temizle": durum, tarih aralığı ve arama kalkar; liste varsayılana döner. */
export function withoutAllSelectionFilters(): string {
  return SELECTION_LIST_PATH;
}

/**
 * Sayfanın sorgu aralığı: `list_selections` toplam sayı döndürmez, bir fazla satır istenir;
 * fazladan satır sonraki sayfa olduğunu gösterir (`splitPage`).
 */
export function pageRange(page: number): { offset: number; limit: number } {
  return { offset: (page - 1) * SELECTION_PAGE_SIZE, limit: SELECTION_PAGE_SIZE + 1 };
}

/** Bir fazla istenen satırları sayfaya böler. */
export function splitPage<T>(rows: readonly T[]): { items: T[]; hasNextPage: boolean } {
  return {
    items: rows.slice(0, SELECTION_PAGE_SIZE),
    hasNextPage: rows.length > SELECTION_PAGE_SIZE,
  };
}
