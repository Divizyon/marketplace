import type { Database } from "@/lib/database.types";
import type { Maturity, ProductStatus } from "@/shared/product-status";
import type { SprintOption } from "@/shared/sprints/types";

export const MISSING_FIELD_KINDS = ["sprint", "maturity"] as const;

export type MissingFieldKind = (typeof MISSING_FIELD_KINDS)[number];

export const MISSING_FIELD_LABELS: Record<MissingFieldKind, string> = {
  sprint: "Sprint",
  maturity: "Olgunluk",
};

export type MaturityOption = {
  code: Maturity;
  label: string;
  description: string | null;
};

export const MATURITY_NOT_ASSIGNABLE_REASON = "Bu ürüne şu an olgunluk atanamaz.";

/**
 * Atanabilir olgunluk kuralı (T-085): hem sunucu sorgusu hem ekran düğmesi bu tek fonksiyonu kullanır.
 * TODO: olgunluk kriteri PO kararı bekliyor
 */
export function canAssignMaturity(): boolean {
  return true;
}

export type MissingInfoProductRow = {
  id: string;
  name: string | null;
  slug: string | null;
  status: ProductStatus;
  source: string | null;
  sprint_id: number | null;
  sprint_label: string | null;
  maturity: Maturity | null;
  updated_at: string;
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
  sprint: number;
  maturity: number;
};

export type MissingInfoListResult = {
  items: MissingInfoProductRow[];
  counts: MissingInfoCounts;
  filtered_count: number;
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
  "live_link_required",
] as const;

export type FillMissingInfoResultCode = (typeof FILL_MISSING_INFO_RESULT_CODES)[number];

export const FILL_MISSING_INFO_RESULT_MESSAGES: Record<FillMissingInfoResultCode, string> = {
  updated: "Eksik bilgi güncellendi.",
  unchanged: "Değer zaten aynı olduğu için değişiklik yapılmadı.",
  not_found: "Ürün bulunamadı ya da silinmiş.",
  sprint_not_applicable: "Sprint yalnızca sprint vakası ürünlerine atanabilir.",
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
  Record<"product_ids" | "sprint_id" | "maturity", string>
>;

export type FillMissingInfoActionResult =
  | { ok: true; data: FillMissingInfoSummary }
  | { ok: false; error: string; fieldErrors?: FillMissingInfoFieldErrors };

export type FillMissingInfoRpcArgs = {
  p_product_ids: string[];
  p_sprint_id: number | null;
  p_maturity: Maturity | null;
};

export type FillMissingInfoRpcRow = {
  product_id: string;
  result: string;
  updated_at: string | null;
};

/*
 * Geçici veritabanı tipi: `marketplace.fill_product_missing_info` (divizyon-veri PR'ı) henüz
 * `src/lib/database.types.ts` içinde yok.
 * TODO(T-085): divizyon-veri PR'ı dev'e uygulanıp `npm run db:types` yenilenince bu geçici tip kaldırılacak.
 */
type MissingInfoFunctions = {
  fill_product_missing_info: {
    Args: FillMissingInfoRpcArgs;
    Returns: FillMissingInfoRpcRow[];
  };
};

export type DatabaseWithMissingInfo = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & MissingInfoFunctions;
  };
};
