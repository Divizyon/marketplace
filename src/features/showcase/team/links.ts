import type { TeamPeriod, TeamQuery } from "./types";

export type RawParams = { [key: string]: string | string[] | undefined };

/** Ekip sayfasının adresi; filtre ve sayfa adreste tutulur, geri tuşu önceki seçime döner. */
export function team_href(slug: string, { period, page }: TeamQuery = { period: null, page: 1 }) {
  const params = new URLSearchParams();
  if (period) params.set("period", period);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/teams/${encodeURIComponent(slug)}${query ? `?${query}` : ""}`;
}

/** Adresi doğrular: yalnız ekibin ürünü olan dönemleri geçerlidir, bozuk değer yok sayılır. */
export function parse_team_query(raw: RawParams, periods: readonly TeamPeriod[]): TeamQuery {
  const first = (key: string) => {
    const value = raw[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const period = first("period");
  const page = first("page");
  return {
    period: filter_periods(periods).some(({ id }) => id === period) ? (period ?? null) : null,
    page: page && /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
  };
}

/** Filtrede yalnız ürünü olan dönemler görünür. */
export function filter_periods(periods: readonly TeamPeriod[]): TeamPeriod[] {
  return periods.filter(({ product_count }) => product_count > 0);
}
