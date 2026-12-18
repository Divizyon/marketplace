export type ProductActivityLogRow = {
  id: number;
  revision_id: string | null;
  action: string;
  details: unknown;
  created_at: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_is_masked: boolean;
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
  actor_id: string | null;
  actor_name: string | null;
  actor_is_masked?: boolean;
  created_at: string;
  changes: ProductFieldChange[];
  reason?: string | null;
  notes?: string[];
};

export type ProductHistoryActorRef = {
  actor_id: string | null;
  actor_name: string | null;
  actor_is_masked?: boolean;
  at: string;
};

export type ProductHistorySummary = {
  created_by: ProductHistoryActorRef | null;
  last_edited_by: ProductHistoryActorRef | null;
  entries: ProductHistoryEntry[];
};

export type ProductHistoryPage = {
  entries: ProductHistoryEntry[];
  has_more: boolean;
  next_before_id: number | null;
  created_by?: ProductHistoryActorRef | null;
  last_edited_by?: ProductHistoryActorRef | null;
};

export type ActivityLogLookup = {
  users?: ReadonlyMap<string, string>;
  guests?: ReadonlyMap<string, string>;
  project_roles?: ReadonlyMap<string, string>;
  teams?: ReadonlyMap<string, string>;
  sprints?: ReadonlyMap<string, string>;
  periods?: ReadonlyMap<string, string>;
  partners?: ReadonlyMap<string, string>;
  categories?: ReadonlyMap<string, string>;
  platforms?: ReadonlyMap<string, string>;
  sources?: ReadonlyMap<string, string>;
  technologies?: ReadonlyMap<string, string>;
  maturity_levels?: ReadonlyMap<string, string>;
};
