import type { Maturity, ProductStatus } from "@/shared/product-status";
import type { PeriodOption } from "@/shared/periods/types";
import type { SprintOption } from "@/shared/sprints/types";
import { SPRINT_SOURCE } from "@/shared/product-rules/submission-checklist";

export const MISSING_FIELD_KINDS = ["team", "sprint", "period", "maturity"] as const;

export type MissingFieldKind = (typeof MISSING_FIELD_KINDS)[number];

export const MISSING_FIELD_LABELS: Record<MissingFieldKind, string> = {
  team: "Ekip",
  sprint: "Sprint",
  period: "Dönem",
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

export const MATURITY_REQUIRES_PASSIVE_TEAM = "Olgunluk yalnızca pasif ekipli ürünlere atanabilir.";

/** "En az bir alan" uyarısı (form, sunucu doğrulaması ve RPC `22023` aynı metni kullanır). */
export const AT_LEAST_ONE_FIELD_ERROR =
  "En az bir alan seçilmelidir: ekip, sprint, dönem veya olgunluk.";

/** RPC `23503` (`period_not_found`): seçilen dönem silinmiş ya da yok. */
export const PERIOD_NOT_FOUND_ERROR =
  "Seçilen dönem bulunamadı ya da silinmiş. Sayfayı yenileyip başka bir dönem seç.";

/**
 * Atanabilir olgunluk kuralı (T-085): Program Ekibi yalnızca pasif ekipli (`is_active === false`)
 * ürünlere olgunluk atayabilir. Hem sunucu sorgusu hem ekran düğmesi bu tek fonksiyonu kullanır.
 */
export function canAssignMaturity(team: Pick<TeamOption, "is_active"> | null | undefined): boolean {
  return team != null && team.is_active === false;
}

/**
 * Sprint kuralı (T-169): sprint yalnız kaynak `sprint_case` iken zorunludur (AC-1.5.1-01; PO 10 Ara).
 * Sayaç, filtre (`queries.ts`) ve tablodaki Sprint hücresi (`MissingInfoManager`) bu fonksiyonları kullanır;
 * böylece filtredeki sayı tabloda "Eksik" görünen ürün sayısına eşit kalır.
 */
export type SprintRequirement = "required" | "not_required" | "no_source";

export function sprintRequirement(source: string | null): SprintRequirement {
  if (source === null || source.trim() === "") return "no_source";
  return source === SPRINT_SOURCE ? "required" : "not_required";
}

/** Sprint eksik mi? Yalnız sprint zorunluyken ve `sprint_id` boşken `true`. */
export function isSprintMissing(source: string | null, sprint_id: number | null): boolean {
  return sprintRequirement(source) === "required" && sprint_id === null;
}

/**
 * Tablodaki Sprint hücresinin durumu (T-169):
 * - `missing`: sprint zorunlu ve boş → "Eksik" rozeti (sayaca ve filtreye girer)
 * - `assigned`: sprint dolu ve etiketi var → etiket
 * - `unknown`: sprint dolu ama etiketi bulunamadı (başlamamış ya da liste okunamadı) → "—"
 * - `not_required`: kaynak `sprint_case` dışında → "Gerekmiyor"
 * - `no_source`: kaynak seçilmemiş → "Kaynak seçilmedi" (eksik sayılmaz)
 */
export type SprintCellState = "missing" | "assigned" | "unknown" | "not_required" | "no_source";

export function sprintCellState(
  row: Pick<MissingInfoProductRow, "source" | "sprint_id" | "sprint_label">,
): SprintCellState {
  if (isSprintMissing(row.source, row.sprint_id)) return "missing";
  if (row.sprint_id !== null) return row.sprint_label ? "assigned" : "unknown";
  const requirement = sprintRequirement(row.source);
  return requirement === "no_source" ? "no_source" : "not_required";
}

export const SPRINT_CELL_TEXT = {
  missing: "Eksik",
  unknown: "—",
  not_required: "Gerekmiyor",
  no_source: "Kaynak seçilmedi",
} as const satisfies Record<Exclude<SprintCellState, "assigned">, string>;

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
  /** Ürünün dönemi (T-092 · US-6.3.1); dönemsizse `null`. */
  period_id: string | null;
  /** Dönemin adı; dönem listesi okunamadıysa ya da dönem silinmişse `null`. */
  period_name: string | null;
  maturity: Maturity | null;
  updated_at: string;
  missing_team: boolean;
  missing_sprint: boolean;
  /** Dönem boş (AC-6.3.1-02): oluşturulma tarihine denk gelen dönem yoktu ya da boşaltıldı. */
  missing_period: boolean;
  missing_maturity: boolean;
  can_assign_maturity: boolean;
};

export type MissingInfoFilter = {
  field: MissingFieldKind | null;
  /** Ürün adı ya da slug araması; yalnız doluyken vardır. */
  q?: string;
};

export type MissingInfoCounts = {
  /** En az bir eksik alanı olan toplam ürün sayısı (tür filtresinden bağımsız). */
  total: number;
  team: number;
  sprint: number;
  period: number;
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
  /** Silinmemiş dönemler (`shared/periods`); okunamazsa boş, dönem adları "—" görünür. */
  periods: PeriodOption[];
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
  live_link_required: "Yayında olgunluk seviyesi için canlı demo veya mağaza bağlantısı gerekir.",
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
  Record<"product_ids" | "team_id" | "sprint_id" | "maturity" | "period_id", string>
>;

export type FillMissingInfoActionResult =
  | { ok: true; data: FillMissingInfoSummary }
  | { ok: false; error: string; fieldErrors?: FillMissingInfoFieldErrors };
