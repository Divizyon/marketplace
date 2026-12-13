import { charLength } from "@/shared/product-rules/fields";
import type { GuestMemberFieldErrors, GuestMemberInput } from "./types";

export const GUEST_NAME_MAX_LENGTH = 100;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Türkçe büyük/küçük harf duyarsız ad normalleştirme (aynı ad uyarısı için, AC-6.2.3-01). */
export function normalizeGuestName(name: string): string {
  return name.trim().replaceAll("İ", "i").replaceAll("I", "ı").toLowerCase();
}

/**
 * Vitrinde nasıl görüneceğinin önizlemesi (AC-6.2.3-03):
 * İzin kapalıysa `"Ekip üyesi · <rol>"` (rol yoksa `"Ekip üyesi"`), açıksa ad düz metin.
 */
export function formatGuestShowcasePreview(
  full_name: string,
  role_label: string | null,
  show_name_in_showcase: boolean,
): string {
  const display = show_name_in_showcase ? full_name : "Ekip üyesi";
  return role_label ? `${display} · ${role_label}` : display;
}

export type GuestMemberParseResult =
  | { ok: true; data: GuestMemberInput }
  | { ok: false; values: GuestMemberInput; fieldErrors: GuestMemberFieldErrors };

/** Hesapsız üye ekleme/düzenleme formu doğrulaması (e-posta/profil istenmez, max 100 karakter). */
export function parseGuestMemberForm(form_data: FormData): GuestMemberParseResult {
  const raw_name = form_data.get("full_name");
  const full_name = typeof raw_name === "string" ? raw_name.trim() : "";

  const raw_role = form_data.get("project_role");
  const project_role =
    typeof raw_role === "string" && raw_role.trim().length > 0 ? raw_role.trim() : null;

  const raw_id = form_data.get("guest_id");
  const guest_id =
    typeof raw_id === "string" && UUID_PATTERN.test(raw_id.trim()) ? raw_id.trim() : null;

  const values: GuestMemberInput = { full_name, project_role, guest_id };
  const fieldErrors: GuestMemberFieldErrors = {};

  if (!full_name) {
    fieldErrors.full_name = "Ad-soyad zorunludur.";
  } else if (charLength(full_name) > GUEST_NAME_MAX_LENGTH) {
    fieldErrors.full_name = `Ad-soyad en fazla ${GUEST_NAME_MAX_LENGTH} karakter olabilir.`;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, values, fieldErrors };
  }

  return { ok: true, data: values };
}
