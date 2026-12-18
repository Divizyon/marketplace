import type { FormState } from "@/shared/result";

export type ContactRequestRow = {
  id: string;
  sender_name: string;
  sender_email: string;
  message: string;
  created_at: string;
};

export type ContactBlockRow = {
  blocked_email: string;
  created_at: string;
};

export type ContactRequestFormState = FormState & {
  sent?: boolean;
};

export type ContactEnabledState = FormState & {
  accepts_contact_requests?: boolean;
};

export type ContactBlockState = FormState & {
  email?: string;
  blocked?: boolean;
};

export type SendContactRequestAction = (
  prev: ContactRequestFormState,
  formData: FormData,
) => Promise<ContactRequestFormState>;

export type SetContactRequestsEnabledAction = (
  prev: ContactEnabledState,
  formData: FormData,
) => Promise<ContactEnabledState>;

export type ContactBlockAction = (
  prev: ContactBlockState,
  formData: FormData,
) => Promise<ContactBlockState>;
