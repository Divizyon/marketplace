import type { FormState } from "@/shared/result";

export type ProjectRoleOption = {
  code: string;
  label: string;
};

/** Hesapsız ekip üyesi kaydı (T-090 · US-6.2.3). */
export type GuestMemberRow = {
  id: string;
  product_id: string;
  full_name: string;
  project_role: string | null;
  project_role_label: string | null;
  position: number;
  show_name_in_showcase: boolean;
  name_visibility_granted_by: string | null;
  name_visibility_granted_at: string | null;
  matched_user_id: string | null;
};

export type GuestMembersPageData = {
  product_id: string;
  product_name: string;
  members: GuestMemberRow[];
  roles: ProjectRoleOption[];
};

export type GuestMemberInput = {
  full_name: string;
  project_role: string | null;
  guest_id: string | null;
};

export type GuestMemberFieldErrors = Partial<Record<"full_name" | "project_role", string>>;

export type GuestMemberFormState = {
  error?: string;
  fieldErrors?: GuestMemberFieldErrors;
  values?: GuestMemberInput;
  duplicate_warning?: string;
  success?: boolean;
};

export type GuestMemberFormAction = (
  state: GuestMemberFormState,
  form_data: FormData,
) => Promise<GuestMemberFormState>;

export type GuestMemberSimpleAction = () => Promise<FormState>;
