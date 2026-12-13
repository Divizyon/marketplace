import type { FormState } from "@/shared/result";

/** Devir adayı: yalnızca aktif çekirdek katılımcı (`is_active = true`, T-091). */
export type TransferCandidate = {
  id: string;
  name: string;
  surname: string;
};

/** Devirde hesapla eşleştirilebilecek hesapsız ekip üyesi (AC-6.2.4-02). */
export type UnmatchedGuestOption = {
  id: string;
  full_name: string;
  project_role_label: string | null;
};

export type CurrentProductOwner = {
  user_id: string;
  name: string | null;
};

export type TransferPanelData = {
  current_owner: CurrentProductOwner | null;
  candidates: TransferCandidate[];
  unmatched_guests: UnmatchedGuestOption[];
};

export type TransferFormValues = {
  target_user_id: string;
  matched_guest_member_id: string | null;
};

export type TransferFieldErrors = Partial<Record<keyof TransferFormValues, string>>;

export type TransferFormState = {
  error?: string;
  fieldErrors?: TransferFieldErrors;
  values?: TransferFormValues;
  success?: boolean;
};

export type TransferFormAction = (
  state: TransferFormState,
  form_data: FormData,
) => Promise<TransferFormState>;

export type RevertTransferAction = () => Promise<FormState>;
