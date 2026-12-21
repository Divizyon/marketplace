/**
 * Vitrinde Yeni çıkanlar zaman çizelgesi (DESIGN.md · Vitrin): ürünler yayın ayına göre gruplanır.
 * Zamanlar UTC saklanır, ay Europe/Istanbul saatine göre belirlenir (ADR v8 §2). Saf fonksiyonlar;
 * veri okumaz.
 */

type Published = { publishedAt: string | null };

export type MonthGroup<T> = {
  /** `YYYY-MM`, İstanbul saatine göre; grupların anahtarı ve sırası. */
  key: string;
  year: number;
  /** 1–12. */
  month: number;
  /** "Aralık ayında çıkanlar". */
  title: string;
  /** Ay içinde en yeni önce. */
  items: T[];
};

const ISTANBUL_MONTH = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "numeric",
});
const MONTH_NAME = new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", month: "long" });

/** Geçerli yayın zamanı (ms); boş ya da çözümlenemeyen tarih `null`. */
function publishedTime(product: Published): number | null {
  if (!product.publishedAt) return null;
  const time = Date.parse(product.publishedAt);
  return Number.isNaN(time) ? null : time;
}

function istanbulYearMonth(time: number): { year: number; month: number } {
  const parts = ISTANBUL_MONTH.formatToParts(new Date(time));
  const value = (type: "year" | "month") => Number(parts.find((p) => p.type === type)?.value);
  return { year: value("year"), month: value("month") };
}

function monthTitle(year: number, month: number): string {
  const name = MONTH_NAME.format(new Date(Date.UTC(year, month - 1, 15)));
  return `${name.charAt(0).toLocaleUpperCase("tr")}${name.slice(1)} ayında çıkanlar`;
}

/**
 * Yayın tarihi dolu en yeni `limit` ürün. Tarihsiz ürünler kesimden önce elenir, böylece bölüm
 * tarihi dolu ürünlerle dolar. Eşit tarihte gelen sıra korunur (ör. `rankChart`'ın ad sırası).
 */
export function latestPublished<T extends Published>(products: readonly T[], limit: number): T[] {
  return products
    .map((product, index) => ({ product, index, time: publishedTime(product) }))
    .filter((entry): entry is { product: T; index: number; time: number } => entry.time !== null)
    .sort((a, b) => b.time - a.time || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.product);
}

/**
 * Ürünleri İstanbul saatine göre yayın ayına gruplar: en yeni ay önce, ay içinde en yeni ürün önce.
 * Tarihsiz ürünler atlanır; ürünü olmayan ay oluşmaz.
 */
export function groupByPublishedMonth<T extends Published>(
  products: readonly T[],
): MonthGroup<T>[] {
  const groups = new Map<string, MonthGroup<T>>();
  for (const product of latestPublished(products, Infinity)) {
    const { year, month } = istanbulYearMonth(publishedTime(product)!);
    const key = `${year}-${String(month).padStart(2, "0")}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, year, month, title: monthTitle(year, month), items: [] };
      groups.set(key, group);
    }
    group.items.push(product);
  }
  return [...groups.values()].sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
}
