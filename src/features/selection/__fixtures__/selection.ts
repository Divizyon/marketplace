/** Seçki testleri için sentetik satırlar (yalnızca testler; repo public). RPC dönüş adlarıyla aynıdır. */

export const SELECTION_ID = "5e1ec710-0000-4000-8000-000000000001";
export const product_id = (n: number) => `9a0d0c70-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const P1 = product_id(1);
export const P2 = product_id(2);
export const P3 = product_id(3);
/** Vitrinden kalkmış ürün: sunuma girmez. */
export const HIDDEN = product_id(4);

export const VERSION = "2026-12-14T10:00:00.000+00:00";

export function selection_row(status = "published") {
  return {
    id: SELECTION_ID,
    title: "Demo Day · Aralık",
    description: "021 x Divizyon ürün ekiplerinin sahne sunumları.",
    event_date: "2026-12-14",
    status,
    short_code: "AB2CD3EF",
    updated_at: "2026-12-12T09:00:00.000+00:00",
    updated_by_name: "Örnek Kişi",
  };
}

export function product_row(n: number, is_public = true) {
  return {
    product_id: product_id(n),
    position: n,
    name: `Örnek ürün ${n}`,
    maturity: n === 1 ? "beta" : "live",
    team_name: `Squad 0${n}`,
    cover_path: n === 1 ? `products/${product_id(n)}/cover.webp` : null,
    note: n === 1 ? "Canlı demo için telefonu hazır tut." : null,
    is_public,
  };
}

export const PRODUCT_ROWS = [product_row(1), product_row(2), product_row(3), product_row(4, false)];

export const CODE_ROWS = [1, 2, 3, 4].map((n) => ({
  product_id: product_id(n),
  short_code: `HK2M3N${n + 3}P`,
}));

export const PUBLIC_PRODUCT_ROWS = [1, 2, 3].map((n) => ({
  id: product_id(n),
  slug: `ornek-urun-${n}`,
  summary: `Örnek ürün ${n} için tek cümlelik özet.`,
}));

export function presentation_row(overrides: Record<string, unknown> = {}) {
  return {
    phase: "live",
    current_product_id: P1,
    presented_product_ids: [P1],
    is_rehearsal: false,
    started_at: "2026-12-14T09:55:00.000+00:00",
    updated_at: VERSION,
    ...overrides,
  };
}

export const viewer_item = (n: number) => ({
  product_id: product_id(n),
  name: `Örnek ürün ${n}`,
  team_name: `Squad 0${n}`,
  cover_path: null,
  slug: `ornek-urun-${n}`,
});
