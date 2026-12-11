import type { Database } from "@/lib/database.types";
import type { Maturity, ProductStatus } from "@/shared/product-status";
import type { SprintOption } from "@/shared/sprints/types";

export const MISSING_FIELD_KINDS = ["team", "sprint", "maturity"] as const;

export type MissingFieldKind = (typeof MISSING_FIELD_KINDS)[number];

export const MISSING_FIELD_LABELS: Record<MissingFieldKind, string> = {
  team: "Ekip",
  sprint: "Sprint",
  maturity: "Olgunluk",
};

export type TeamOption = {
  id: string;
  name: string;
  /** `false`: programda olmayan (pasif) ekip. */
  is_active: boolean;
};

export type MaturityOption = {
  code: Maturity;
  label: string;
  description: string | null;
};

export const MATURITY_REQUIRES_PASSIVE_TEAM =
  "Olgunluk yalnızca pasif ekipli ürünlere atanabilir.";

/**
 * Atanabilir olgunluk kuralı (T-085): Program Ekibi yalnızca pasif ekipli (`is_active === false`)
 * ürünlere olgunluk atayabilir. Hem sunucu sorgusu hem ekran düğmesi bu tek fonksiyonu kullanır.
 */
export function canAssignMaturity(team: Pick<TeamOption, "is_active"> | null | undefined): boolean {
  return team != null && team.is_active === false;
}

export type MissingInfoProductRow = {
  id: string;
  name: string | null;
  slug: string | null;
  status: ProductStatus;
  source: string | null;
  team_id: string | null;
  team_name: string | null;
  team_is_active: boolean | null;
  sprint_id: number | null;
  sprint_label: string | null;
  maturity: Maturity | null;
  updated_at: string;
  missing_team: boolean;
  missing_sprint: boolean;
  missing_maturity: boolean;
  can_assign_maturity: boolean;
};

export type MissingInfoFilter = {
  field: MissingFieldKind | null;
};

export type MissingInfoCounts = {
  /** En az bir eksik alanı olan toplam ürün sayısı (tür filtresinden bağımsız). */
  total: number;
  team: number;
  sprint: number;
  maturity: number;
};

export type MissingInfoListResult = {
  items: MissingInfoProductRow[];
  counts: MissingInfoCounts;
  filtered_count: number;
  /** Aktif ve pasif tüm ekipler (`is_active` ile ayırt edilir). */
  teams: TeamOption[];
  /** Başlamış sprintler. */
  sprints: SprintOption[];
  /** `marketplace.maturity_levels` kayıtları (`description` dahil). */
  maturity_levels: MaturityOption[];
};

export const FILL_MISSING_INFO_RESULT_CODES = [
  "updated",
  "unchanged",
  "not_found",
  "sprint_not_applicable",
  "maturity_not_allowed",
  "live_link_required",
] as const;

export type FillMissingInfoResultCode = (typeof FILL_MISSING_INFO_RESULT_CODES)[number];

export const FILL_MISSING_INFO_RESULT_MESSAGES: Record<FillMissingInfoResultCode, string> = {
  updated: "Eksik bilgi güncellendi.",
  unchanged: "Değer zaten aynı olduğu için değişiklik yapılmadı.",
  not_found: "Ürün bulunamadı ya da silinmiş.",
  sprint_not_applicable: "Sprint yalnızca sprint vakası ürünlerine atanabilir.",
  maturity_not_allowed: MATURITY_REQUIRES_PASSIVE_TEAM,
  live_link_required:
    "Yayında olgunluk seviyesi için canlı demo veya mağaza bağlantısı gerekir.",
};

export function isFillMissingInfoResultCode(value: string): value is FillMissingInfoResultCode {
  return (FILL_MISSING_INFO_RESULT_CODES as readonly string[]).includes(value);
}

export function formatFillMissingInfoResultMessage(code: FillMissingInfoResultCode): string {
  return FILL_MISSING_INFO_RESULT_MESSAGES[code];
}

export type FillMissingInfoItemResult = {
  product_id: string;
  result: FillMissingInfoResultCode;
  message: string;
  updated_at: string | null;
};

export type FillMissingInfoSummary = {
  results: FillMissingInfoItemResult[];
  updated_count: number;
  unchanged_count: number;
  skipped_count: number;
};

export type FillMissingInfoFieldErrors = Partial<
  Record<"product_ids" | "team_id" | "sprint_id" | "maturity", string>
>;

export type FillMissingInfoActionResult =
  | { ok: true; data: FillMissingInfoSummary }
  | { ok: false; error: string; fieldErrors?: FillMissingInfoFieldErrors };

export type FillMissingInfoRpcArgs = {
  p_product_ids: string[];
  p_team_id: string | null;
  p_sprint_id: number | null;
  p_maturity: Maturity | null;
};

export type FillMissingInfoRpcRow = {
  product_id: string;
  result: string;
  updated_at: string | null;
};

/*
 * Geçici veritabanı tipleri: `marketplace.teams`, `marketplace.products.team_id` ve
 * `marketplace.fill_product_missing_info` (divizyon-veri sprint-ekip PR'ı) henüz
 * `src/lib/database.types.ts` içinde yok.
 * TODO(T-085): divizyon-veri PR'ı dev'e uygulanıp `npm run db:types` yenilenince bu geçici tip kaldırılacak.
 */
type TeamsTable = {
  Row: {
    id: string;
    squad_id: number | null;
    name: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
  };
  Insert: {
    id?: string;
    squad_id?: number | null;
    name: string;
    is_active?: boolean;
    created_at?: string;
    updated_at?: string;
  };
  Update: {
    id?: string;
    squad_id?: number | null;
    name?: string;
    is_active?: boolean;
    created_at?: string;
    updated_at?: string;
  };
  Relationships: [];
};

type ProductsWithTeamId = Omit<Database["marketplace"]["Tables"]["products"], "Row"> & {
  Row: Database["marketplace"]["Tables"]["products"]["Row"] & {
    team_id: string | null;
  };
};

type MissingInfoFunctions = {
  fill_product_missing_info: {
    Args: FillMissingInfoRpcArgs;
    Returns: FillMissingInfoRpcRow[];
  };
};

export type DatabaseWithMissingInfo = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Tables" | "Functions"> & {
    Tables: Omit<Database["marketplace"]["Tables"], "products"> & {
      products: ProductsWithTeamId;
      teams: TeamsTable;
    };
    Functions: Database["marketplace"]["Functions"] & MissingInfoFunctions;
  };
};
