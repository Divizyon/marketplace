import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { UUID_PATTERN } from "./paths";
import { get_selection_detail } from "./queries";
import { READ_ERROR } from "./stage-data";

/** Erişim istatistikleri (US-4.3.3): kanal ve etkinlik gününe göre açılış sayıları. */
export type AccessStatsRow = {
  /** `null`: seçki sayfası ziyaretleri (ürüne bağlı değil). */
  product_id: string | null;
  name: string;
  qr: number;
  short_link: number;
  selection_page: number;
  total: number;
  before_event: number;
  event_day: number;
  after_event: number;
};

export type AccessStats = { title: string; rows: AccessStatsRow[] };

export const SELECTION_PAGE_LABEL = "Seçki sayfası";

/**
 * Seçkinin erişim istatistikleri. Yalnızca Program Ekibi. İlk satır seçki sayfası ziyaretleri, sonra
 * ürünler en çok açılandan aza (eşitlikte RPC sırası: seçkiden çıkarılanlar sonda).
 */
export async function get_access_stats(selection_id: string): Promise<Result<AccessStats | null>> {
  await requireProgramTeam();
  if (!UUID_PATTERN.test(selection_id)) return ok(null);
  const db = await createClient();
  const [selection, stats] = await Promise.all([
    get_selection_detail(selection_id),
    db.schema("marketplace").rpc("get_selection_access_stats", { p_selection_id: selection_id }),
  ]);
  if (!selection.ok) return selection;
  if (!selection.data) return ok(null);
  if (stats.error) {
    console.error(
      "[selection] erişim istatistikleri okunamadı",
      stats.error.code,
      stats.error.message,
    );
    return fail(READ_ERROR);
  }
  const rows = (stats.data ?? []).map((row): AccessStatsRow => ({
    ...row,
    product_id: row.product_id ?? null,
    name: row.product_id ? row.name : SELECTION_PAGE_LABEL,
  }));
  const page = rows.filter((r) => r.product_id === null);
  const products = rows.filter((r) => r.product_id !== null).sort((a, b) => b.total - a.total);
  return ok({ title: selection.data.title, rows: [...page, ...products] });
}

const CSV_COLUMNS = [
  ["Ürün", "name"],
  ["QR", "qr"],
  ["Kısa bağlantı", "short_link"],
  ["Seçki sayfası", "selection_page"],
  ["Toplam", "total"],
  ["Etkinlik öncesi", "before_event"],
  ["Etkinlik günü", "event_day"],
  ["Etkinlik sonrası", "after_event"],
] as const satisfies readonly (readonly [string, keyof AccessStatsRow])[];

/** Hücre: tırnaklar ikilenir; =, +, -, @, sekme ve CR ile başlayan metin formül sayılmasın diye `'` alır. */
function csv_cell(value: string | number | null): string {
  if (typeof value === "number") return String(value);
  const text = value ?? "";
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/**
 * Excel'de Türkçe karakterler bozulmasın diye UTF-8 BOM, virgül ayırıcı, CRLF satır sonu.
 * "Etkinlik öncesi" ekrandan farklı olarak her zaman sütundur (sabit biçim).
 */
export function to_csv(rows: readonly AccessStatsRow[]): string {
  const lines = [
    CSV_COLUMNS.map(([label]) => csv_cell(label)).join(","),
    ...rows.map((row) => CSV_COLUMNS.map(([, key]) => csv_cell(row[key])).join(",")),
  ];
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** İndirme adı: ASCII yedek `filename` ve UTF-8 `filename*` (RFC 6266). */
export function csv_disposition(title: string): string {
  const base = `${title.trim() || "secki"} erisim istatistikleri`;
  const ascii =
    base
      .normalize("NFKD")
      .replace(/ı/g, "i")
      .replace(/İ/g, "I")
      .replace(/[^\x20-\x7e]/g, "")
      .replace(/[^A-Za-z0-9 _-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .toLowerCase() || "secki-erisim";
  const utf8 = `${title.trim() || "Seçki"} erişim istatistikleri.csv`;
  return `attachment; filename="${ascii}.csv"; filename*=UTF-8''${encodeURIComponent(utf8)}`;
}
