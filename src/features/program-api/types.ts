/**
 * Program İzleme API'si v1 tipleri (docs/program-izleme-veri-sozlesmesi.md).
 *
 * `ProductSourceRow`, divizyon-veri'de yazılacak `marketplace.api_list_products` /
 * `api_get_product` RPC'lerinin döndüreceği satırdır (SQL taslağı: PR CU-z8r3feb5ef).
 * TODO: RPC'ler divizyon-veri'de birleşince `npm run db:types` ile üretilen tiplerle değiştir.
 */

export type ProductSourceRow = {
  id: string;
  name: string | null;
  summary: string | null;
  category: string | null;
  /** DB'de tek kolon (`products.platform`); sözleşmede dizi. */
  platform: string | null;
  source: string | null;
  slug: string | null;
  status: string;
  updated_at: string;
  /** Yeniden yayında güncellenir (ADR v8 §4.4); yalnızca ilk yayın kaydı yoksa kullanılır. */
  published_at: string | null;
  /** activity_log'daki en eski `published` kaydının zamanı. */
  first_published_log_at: string | null;
  /** activity_log'daki en yeni `unpublished` kaydının zamanı. */
  last_unpublished_log_at: string | null;
  is_past_period: boolean | null;
  maturity: string | null;
  sprint_id: number | null;
  sprint_name: string | null;
  /**
   * `marketplace.teams` (divizyon-veri PR CU-z8r3feb5ek) birleşene kadar RPC bu kolonları
   * döndürmez; bu yüzden isteğe bağlıdır.
   * TODO: Arda'nın PR'ı birleşince `npm run db:types` ile yeniden üret.
   */
  team_id?: string | null;
  team_name?: string | null;
  team_is_active?: boolean | null;
};

export type MaturityHistorySourceRow = {
  previous_maturity: string | null;
  new_maturity: string | null;
  changed_at: string;
  is_baseline: boolean;
};

export type ProductPage = { total: number; rows: ProductSourceRow[] };

export type ApiRef = { id: string; name: string };

export type ApiTeam = { id: string; name: string; is_active: boolean };

export type ApiSprint = { id: string; name: string; period: ApiRef | null };

export type ApiProduct = {
  id: string;
  name: string | null;
  summary: string | null;
  category: string | null;
  platforms: string[];
  source: string | null;
  url: string;
  status: string;
  is_active: boolean;
  first_published_at: string | null;
  updated_at: string;
  unpublished_at: string | null;
  is_past_period: boolean;
  period: ApiRef | null;
  maturity: ApiRef | null;
  team: ApiTeam | null;
  sprint: ApiSprint | null;
};

export type ApiMaturityHistoryEntry = {
  from: string | null;
  to: string | null;
  changed_at: string;
  is_estimated: boolean;
};
