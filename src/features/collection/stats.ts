/**
 * Koleksiyon istatistikleri (T-132 · US-8.2.4): zaman aralığı ve CSV. Saf kod; okuma burada değildir.
 * Toplamlar veritabanında alınır (1000 satır sınırı), okuma fonksiyonunun migration'ı bekleniyor.
 */
export const STATS_RANGES = [
  { value: "7", days: 7, label: "7 gün" },
  { value: "30", days: 30, label: "30 gün" },
  { value: "all", days: null, label: "Tümü" },
] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

/** Adresteki aralık parametresi: `?range=30`. */
export const STATS_RANGE_PARAM = "range";

/** Bilinmeyen ya da tekrarlanan değer ilk aralığa (7 gün) düşer. */
export function parse_stats_range(value: unknown): StatsRange {
  return STATS_RANGES.find((range) => range.value === value) ?? STATS_RANGES[0];
}

export type CollectionProductOpens = { product_id: string; name: string; opens: number };

export type CollectionStats = {
  page: number;
  qr: number;
  embed: number;
  /** En çok açılandan aza; koleksiyondan sonradan çıkan ürünler dahil. */
  products: readonly CollectionProductOpens[];
};

/** Ziyaret satırları; ekranda ve CSV'de aynı ad ve sırayla. */
export function visit_rows(stats: CollectionStats): readonly { label: string; count: number }[] {
  return [
    { label: "Sayfa ziyareti", count: stats.page },
    { label: "QR'dan gelen ziyaret", count: stats.qr },
    { label: "Gömmeden gelen ziyaret", count: stats.embed },
  ];
}

export function has_stats(stats: CollectionStats): boolean {
  return stats.products.length > 0 || visit_rows(stats).some((row) => row.count > 0);
}

/** Tırnaklar ikilenir; =, +, -, @, sekme ve CR ile başlayan metin formül sayılmasın diye `'` alır. */
function csv_cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Seçki CSV'siyle aynı biçim (T-078): UTF-8 BOM, virgül ayırıcı, CRLF satır sonu. */
export function to_csv(stats: CollectionStats, range: StatsRange): string {
  const rows: (string | number)[][] = [
    ["Zaman aralığı", "Ölçüm", "Ürün", "Sayı"],
    ...visit_rows(stats).map((row) => [range.label, row.label, "", row.count]),
    ...stats.products.map((row) => [range.label, "Ürün açılışı", row.name, row.opens]),
  ];
  return `﻿${rows.map((row) => row.map(csv_cell).join(",")).join("\r\n")}\r\n`;
}

/** İndirme adı: ASCII yedek `filename` ve UTF-8 `filename*` (RFC 6266). */
export function csv_disposition(slug: string, title: string, range: StatsRange): string {
  const utf8 = `${title.trim() || "Koleksiyon"} istatistikleri (${range.label}).csv`;
  // encodeURIComponent ' ( ) * bırakır; RFC 8187 bunları filename* içinde kabul etmez.
  const encoded = encodeURIComponent(utf8).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  const ascii = `${slug.replace(/[^a-z0-9-]/g, "") || "koleksiyon"}-istatistik-${range.value}.csv`;
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
