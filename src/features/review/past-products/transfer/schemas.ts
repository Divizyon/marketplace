import type { TransferFieldErrors, TransferFormValues } from "./types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TransferParseResult =
  | { ok: true; data: TransferFormValues }
  | { ok: false; values: TransferFormValues; fieldErrors: TransferFieldErrors };

/** Yönetim devri formu doğrulaması (T-091 · AC-6.2.4-01/02). */
export function parseTransferForm(form_data: FormData): TransferParseResult {
  const raw_target = form_data.get("target_user_id");
  const target_user_id = typeof raw_target === "string" ? raw_target.trim() : "";

  const raw_guest = form_data.get("matched_guest_member_id");
  const guest_trimmed = typeof raw_guest === "string" ? raw_guest.trim() : "";
  const matched_guest_member_id = guest_trimmed.length > 0 ? guest_trimmed : null;

  const values: TransferFormValues = { target_user_id, matched_guest_member_id };
  const fieldErrors: TransferFieldErrors = {};

  if (!target_user_id) {
    fieldErrors.target_user_id = "Devralacak katılımcıyı seçin.";
  } else if (!UUID_PATTERN.test(target_user_id)) {
    fieldErrors.target_user_id = "Geçersiz katılımcı seçimi.";
  }

  if (matched_guest_member_id && !UUID_PATTERN.test(matched_guest_member_id)) {
    fieldErrors.matched_guest_member_id = "Geçersiz hesapsız üye seçimi.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, values, fieldErrors };
  }

  return { ok: true, data: values };
}
