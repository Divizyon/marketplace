import type { ApiSprint, ApiTeam, ProductSourceRow } from "./types";

/**
 * Ekip ve sprint alanları (T-084 · US-5.2.2). Ayrı modül: `marketplace.teams` ve
 * `products.team_id` divizyon-veri PR CU-z8r3feb5ek birleşene kadar yoktur; o zamana kadar
 * satırda ekip kolonları gelmez ve `team` null döner. Ürün listeden çıkarılmaz.
 * Üye bilgisi hiçbir zaman okunmaz ve gönderilmez.
 */
export function to_team(row: ProductSourceRow): ApiTeam | null {
  if (!row.team_id || !row.team_name) return null;
  return { id: row.team_id, name: row.team_name, is_active: row.team_is_active === true };
}

/** Sprint kimliği `ortak.sprints.id` (sayısal); sözleşmede string. Dönem E6'ya kadar null. */
export function to_sprint(row: ProductSourceRow): ApiSprint | null {
  if (row.sprint_id == null || !row.sprint_name) return null;
  return { id: String(row.sprint_id), name: row.sprint_name, period: null };
}
