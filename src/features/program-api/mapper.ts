import { to_maturity, to_maturity_id } from "./maturity";
import { to_sprint, to_team } from "./team-sprint";
import type {
  ApiMaturityHistoryEntry,
  ApiProduct,
  MaturityHistorySourceRow,
  ProductSourceRow,
} from "./types";

const EXPOSED_STATUSES = new Set(["published", "archived", "unpublished"]);

/**
 * Sözleşmedeki gönderilen ürün kümesi: Yayında, Arşivlendi ve daha önce yayımlanıp kaldırılmış.
 * Kapsam RPC'de de uygulanır; bu ikinci kontrol taslak ya da incelemedeki ürünün hiçbir koşulda
 * yanıta girmemesi içindir.
 */
export function is_exposed(row: ProductSourceRow): boolean {
  return (
    EXPOSED_STATUSES.has(row.status) && Boolean(row.first_published_log_at ?? row.published_at)
  );
}

/** ISO 8601, UTC, `Z` ekiyle (Postgres `+00:00` biçimini çevirir). */
export function to_utc(value: string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

/**
 * RPC satırını sözleşmedeki 17 alana çevirir. Alan listesi beyaz listedir: satırda başka kolon
 * gelse de (gerekçe, destek e-postası, üye bilgisi) yanıta geçmez.
 */
export function to_api_product(row: ProductSourceRow, origin: string): ApiProduct {
  return {
    id: row.id,
    name: row.name,
    summary: row.summary,
    category: row.category,
    platforms: row.platform ? [row.platform] : [],
    source: row.source,
    url: `${origin}/showcase/${encodeURIComponent(row.slug ?? row.id)}`,
    status: row.status,
    is_active: row.status !== "unpublished",
    // AC-2.3.1-05: ilk yayın değişmez; published_at yeniden yayında güncellenir, yalnızca yedek.
    first_published_at: to_utc(row.first_published_log_at ?? row.published_at),
    updated_at: to_utc(row.updated_at) as string,
    unpublished_at: row.status === "unpublished" ? to_utc(row.last_unpublished_log_at) : null,
    is_past_period: row.is_past_period === true,
    period: null,
    maturity: to_maturity(row.maturity),
    team: to_team(row),
    sprint: to_sprint(row),
  };
}

export function to_api_maturity_history(
  rows: MaturityHistorySourceRow[],
): ApiMaturityHistoryEntry[] {
  // Eskiden yeniye (RPC de böyle sıralar; eşit zamanda RPC sırası korunur: sort kararlıdır).
  const sorted = [...rows].sort((a, b) => Date.parse(a.changed_at) - Date.parse(b.changed_at));
  return sorted.map((r) => ({
    from: to_maturity_id(r.previous_maturity),
    to: to_maturity_id(r.new_maturity),
    changed_at: to_utc(r.changed_at) as string,
    is_estimated: r.is_baseline,
  }));
}
