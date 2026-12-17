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
