"use server";

import { revalidatePath } from "next/cache";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/shared/result";
import { E6_SCOPE_REQUIRED_ERROR, checkProductE6Scope } from "../scope";
import {
  listGuestMembersDb,
  removeGuestMemberRpc,
  reorderGuestMembersRpc,
  setGuestMemberVisibilityRpc,
  upsertGuestMemberRpc,
} from "./rpc";
import { normalizeGuestName, parseGuestMemberForm } from "./schemas";
import type { GuestMemberFormState } from "./types";

const NO_PERMISSION_ERROR = "Bu işlem için Program Ekibi geçmiş dönem ürün yetkisi gerekli.";
const SAVE_ERROR = "Hesapsız üye kaydedilemedi. Birazdan tekrar dene.";
const GUEST_NOT_FOUND_ERROR = "Hesapsız üye kaydı bulunamadı. Sayfayı yenileyip tekrar dene.";
const INVALID_GUEST_ERROR = "Hesapsız üye bilgileri geçersiz. Alanları kontrol edip tekrar dene.";
const REMOVE_ERROR = "Hesapsız üye çıkarılamadı. Birazdan tekrar dene.";
const REORDER_ERROR = "Sıralama güncellenemedi. Sayfayı yenileyip tekrar dene.";
const VISIBILITY_ERROR = "Görünürlük izni güncellenemedi. Birazdan tekrar dene.";

function mapGuestPermissionError(hint?: string | null): string {
  if (hint === "program_managed_product_required") return E6_SCOPE_REQUIRED_ERROR;
  return NO_PERMISSION_ERROR;
}

function mapGuestInvalidError(hint?: string | null): string {
  if (hint === "guest_member_not_found") return GUEST_NOT_FOUND_ERROR;
  return INVALID_GUEST_ERROR;
}

function revalidateGuestPaths(product_id: string) {
  revalidatePath(`/review/past-products/${product_id}/guests`);
  revalidatePath("/review/past-products");
  revalidatePath("/");
}

/**
 * Hesapsız ekip üyesi ekler veya günceller (T-090 · AC-6.2.3-01/02).
 * Aynı Türkçe adla başka bir hesapsız üye varsa kaydı engellemez, bilgilendirici uyarı döner.
 */
export async function upsertGuestMemberAction(
  product_id: string,
  _state: GuestMemberFormState,
  form_data: FormData,
): Promise<GuestMemberFormState> {
  await requireProgramTeam();
  const parsed = parseGuestMemberForm(form_data);
  if (!parsed.ok) return { values: parsed.values, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok || !scope.is_program_managed) {
    return { values: parsed.data, error: E6_SCOPE_REQUIRED_ERROR };
  }

  const existing_res = await listGuestMembersDb(supabase, product_id);
  const target_norm = normalizeGuestName(parsed.data.full_name);
  const duplicate = (existing_res.data ?? []).find(
    (row) =>
      row.id !== parsed.data.guest_id && normalizeGuestName(row.full_name) === target_norm,
  );

  const { data, error } = await upsertGuestMemberRpc(supabase, {
    p_product_id: product_id,
    p_full_name: parsed.data.full_name,
    p_project_role: parsed.data.project_role,
    p_guest_id: parsed.data.guest_id,
  });

  if (error?.code === "42501") {
    return { values: parsed.data, error: mapGuestPermissionError(error.hint) };
  }
  if (error?.code === "22023") {
    return { values: parsed.data, error: mapGuestInvalidError(error.hint) };
  }
  if (error || !data?.[0]) {
    console.error("[review/guest-members] upsert:", error?.code, error?.hint);
    return { values: parsed.data, error: SAVE_ERROR };
  }

  revalidateGuestPaths(product_id);
  return {
    success: true,
    duplicate_warning: duplicate
      ? `“${duplicate.full_name}” adıyla kayıtlı başka bir hesapsız üye zaten var.`
      : undefined,
  };
}

/** Hesapsız ekip üyesini çıkarır (T-090 · AC-6.2.3-02). */
export async function removeGuestMemberAction(
  product_id: string,
  guest_id: string,
): Promise<FormState> {
  await requireProgramTeam();
  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok || !scope.is_program_managed) return { error: E6_SCOPE_REQUIRED_ERROR };

  const { data, error } = await removeGuestMemberRpc(supabase, {
    p_product_id: product_id,
    p_guest_id: guest_id,
  });

  if (error?.code === "42501") return { error: mapGuestPermissionError(error.hint) };
  if (error || data !== true) return { error: REMOVE_ERROR };

  revalidateGuestPaths(product_id);
  return { success: true };
}

/** Hesapsız ekip üyelerini yeniden sıralar (T-090 · AC-6.2.3-02). */
export async function reorderGuestMembersAction(
  product_id: string,
  ordered_ids: string[],
): Promise<FormState> {
  await requireProgramTeam();
  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok || !scope.is_program_managed) return { error: E6_SCOPE_REQUIRED_ERROR };

  const { data, error } = await reorderGuestMembersRpc(supabase, {
    p_product_id: product_id,
    p_ordered_ids: ordered_ids,
  });

  if (error?.code === "42501") return { error: mapGuestPermissionError(error.hint) };
  if (error || data !== true) return { error: REORDER_ERROR };

  revalidateGuestPaths(product_id);
  return { success: true };
}

/**
 * Hesapsız üyenin vitrinde ad görünürlüğü iznini açar/kapatır (T-090 · AC-6.2.3-03/04).
 * Açan kişi ve tarih sunucu/DB katmanında izin kaydı olarak yazılır.
 */
export async function setGuestMemberVisibilityAction(
  product_id: string,
  guest_id: string,
  show_name: boolean,
): Promise<FormState> {
  await requireProgramTeam();
  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok || !scope.is_program_managed) return { error: E6_SCOPE_REQUIRED_ERROR };

  const { data, error } = await setGuestMemberVisibilityRpc(supabase, {
    p_product_id: product_id,
    p_guest_id: guest_id,
    p_show_name: show_name,
  });

  if (error?.code === "42501") return { error: mapGuestPermissionError(error.hint) };
  if (error || data !== true) return { error: VISIBILITY_ERROR };

  revalidateGuestPaths(product_id);
  return { success: true };
}
