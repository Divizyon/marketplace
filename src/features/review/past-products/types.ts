import type { PeriodOption } from "@/shared/periods/types";
import type { ProductStatus } from "@/shared/product-status";
import type { FormState } from "@/shared/result";
import type { SprintOption } from "@/shared/sprints/types";

export type DictionaryOption = {
  code: string;
  label: string;
  description?: string | null;
};

export type PartnerOption = {
  id: string;
  name: string;
};

export type PastProductTeamOption = {
  id: string;
  name: string;
  is_active: boolean;
};

export type PastProductFormOptions = {
  categories: DictionaryOption[];
  platforms: DictionaryOption[];
  sources: DictionaryOption[];
  maturity_levels: DictionaryOption[];
  technologies: DictionaryOption[];
  partners: PartnerOption[];
  periods: PeriodOption[];
  teams: PastProductTeamOption[];
  sprints: SprintOption[];
};

export type PastProductInput = {
  name: string;
  summary: string | null;
  description: string | null;
  category: string | null;
  platform: string | null;
  source: string | null;
  slug: string | null;
  partner_id: string | null;
  support_email: string | null;
  maturity: string | null;
  video_url: string | null;
  technologies: string[];
  sprint_id: number | null;
  period_id: string | null;
  team_id: string | null;
};

export type PastProductField = keyof PastProductInput;
export type PastProductFieldErrors = Partial<Record<PastProductField, string>>;

export type SimilarProductMatch = {
  id: string;
  name: string;
  slug: string | null;
  status: string;
};

export type PastProductChecklistItem = {
  field: PastProductField;
  label: string;
  satisfied: boolean;
  reason?: string;
};

export type PastProductChecklistResult = {
  ready: boolean;
  items: PastProductChecklistItem[];
  missing: PastProductChecklistItem[];
};

export type PastDraftRow = {
  id: string;
  name: string;
  summary: string | null;
  description: string | null;
  category: string | null;
  platform: string | null;
  source: string | null;
  slug: string | null;
  sprint_id: number | null;
  period_id: string | null;
  period_name: string | null;
  team_id: string | null;
  team_name: string | null;
  team_is_active: boolean | null;
  published_at: string | null;
  updated_at: string;
  checklist: PastProductChecklistResult;
};

export type ManagedProductRow = {
  id: string;
  name: string;
  status: ProductStatus;
  period_name: string | null;
  team_name: string | null;
  team_is_active: boolean | null;
  is_past_period: boolean;
  updated_at: string;
};

export type ProductFieldChange = {
  field: string;
  field_label: string;
  from: string;
  to: string;
};

export type ProductHistoryEntry = {
  id: number;
  action: string;
  action_label: string;
  actor_id: string;
  actor_name: string | null;
  created_at: string;
  changes: ProductFieldChange[];
  reason?: string | null;
};

export type ProductHistorySummary = {
  created_by: { actor_id: string; actor_name: string | null; at: string } | null;
  last_edited_by: { actor_id: string; actor_name: string | null; at: string } | null;
  entries: ProductHistoryEntry[];
};

export type PastProductEditData = {
  id: string;
  status: ProductStatus;
  updated_at: string;
  unpublish_reason: string | null;
  has_pending_revision: boolean;
  is_past_period: boolean;
  team_is_active: boolean | null;
  values: PastProductInput;
  checklist: PastProductChecklistResult;
  options: PastProductFormOptions;
  history: ProductHistorySummary;
};

export type PastProductFormState = {
  error?: string;
  fieldErrors?: PastProductFieldErrors;
  values?: PastProductInput;
  created_id?: string;
  published?: boolean;
  success?: boolean;
};

export type PastProductFormAction = (
  state: PastProductFormState,
  form_data: FormData,
) => Promise<PastProductFormState>;

export type PastDraftAction = () => Promise<FormState>;
