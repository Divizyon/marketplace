/**
 * İnceleme panelindeki listelerin ortak sayfalaması: sayfa başına 5 satır, sayfa numarası adreste
 * (`?page=` ya da bölüme özel ad). Listesi zaten tam okunan sayfalar sunucuda dilimler
 * (shortcut: tüm satırlar okunur, yalnız gösterim sayfalanır; liste binlere çıkarsa sorguya taşı).
 */
export const PAGE_SIZE = 5;

/** Sayfa numarası: yalnızca rakamlardan oluşan, 1 ya da daha büyük güvenli tamsayı; aksi 1. */
export function parsePage(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || !/^\d+$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

export type PagedItems<T> = { items: T[]; page: number; total: number };

/** İstenen sayfayı döner; sayfa numarası son sayfaya çekilir, boş sayfa açılmaz. */
export function paginate<T>(items: readonly T[], page: number, size = PAGE_SIZE): PagedItems<T> {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages);
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    total: items.length,
  };
}

/** `base` yolu ve mevcut parametreler korunarak `key` sayfa parametresi yazılır (1. sayfada yazılmaz). */
export function pageHref(
  base: string,
  params: Record<string, string | undefined>,
  key: string,
  page: number,
  anchor?: string,
): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) if (value) search.set(name, value);
  if (page > 1) search.set(key, String(page));
  return `${base}${search.size ? `?${search}` : ""}${anchor ? `#${anchor}` : ""}`;
}
