import type { PeriodOption } from "@/shared/periods/types";
import type { FormState } from "@/shared/result";

export type TeamPeriodItem = {
  id: string;
  name: string;
};

/** Program Ekibi ekip yönetimi satırı (T-089 · US-6.2.2). */
export type ReviewTeam = {
  id: string;
  name: string;
  is_active: boolean;
  squad_id: number | null;
  periods: TeamPeriodItem[];
  /** Silinmemiş ürün sayısı (tabloda gösterilir). */
  product_count: number;
  /** Yumuşak silinmişler dahil bağlı ürün varlığı (`delete_team` RESTRICT kuralıyla birebir). */
  has_any_products: boolean;
  updated_at: string;
};

export type ReviewTeamsData = {
  teams: ReviewTeam[];
  periods: PeriodOption[];
};

export type TeamFormValues = {
  name: string;
  is_active: boolean;
  period_ids: string[];
};

export type TeamFieldErrors = Partial<Record<"name" | "period_ids", string>>;

/** Aynı Türkçe adla eşleşen mevcut ekip bilgisi (AC-6.2.2-01). */
export type ExistingTeamMatch = {
  id: string;
  name: string;
  is_active?: boolean;
};

export type TeamFormState = {
  error?: string;
  fieldErrors?: TeamFieldErrors;
  values?: TeamFormValues;
  existing_team?: ExistingTeamMatch;
  success?: boolean;
};

export type TeamFormAction = (state: TeamFormState, form_data: FormData) => Promise<TeamFormState>;
export type DeleteTeamAction = () => Promise<FormState>;
