"use server";

import { revalidatePath } from "next/cache";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseProducts } from "@/shared/cache/tags";
import type { FormState } from "@/shared/result";
import { E6_SCOPE_REQUIRED_ERROR, checkProductE6Scope } from "../scope";
import { notifyPastProductTransfer } from "./notify";
import { adminTransferProductOwnershipRpc, revertProductOwnershipTransferRpc } from "./rpc";
import { parseTransferForm } from "./schemas";
import type { TransferFormState } from "./types";

const NO_PERMISSION_ERROR = "Bu işlem için Program Ekibi geçmiş dönem ürün yetkisi gerekli.";
const TRANSFER_ERROR = "Yönetim devredilemedi; mevcut yönetim korundu. Tekrar dene.";
const REVERT_ERROR = "Devir geri alınamadı. Sayfayı yenileyip tekrar dene.";
const STALE_ERROR = "Ürün başka bir işlemle değişmiş. Sayfayı yenileyip tekrar dene.";
const INVALID_CANDIDATE_ERROR = "Devralacak kişi aktif çekirdek katılımcı olmalıdır.";
const GUEST_NOT_FOUND_ERROR =
  "Eşleştirilecek hesapsız üye bu üründe bulunamadı. Sayfayı yenileyip tekrar dene.";

function mapTransferPermissionError(hint?: string | null): string {
  if (hint === "program_managed_product_required") return E6_SCOPE_REQUIRED_ERROR;
  return NO_PERMISSION_ERROR;
}

function mapTransferInvalidError(hint?: string | null): string {
  if (hint === "invalid_transfer_candidate") return INVALID_CANDIDATE_ERROR;
  if (hint === "guest_member_not_found") return GUEST_NOT_FOUND_ERROR;
  return TRANSFER_ERROR;
}

function revalidateTransferPaths(product_id: string) {
  revalidatePath(`/review/past-products/${product_id}`);
  revalidatePath(`/review/past-products/${product_id}/guests`);
  revalidatePath("/review/past-products");
  revalidatePath("/products");
  revalidatePath("/");
  revalidatePath("/showcase/[slug]", "page");
  expireShowcaseProducts({ id: product_id });
}

/**
 * Ürün yönetimini aktif katılımcıya devreder (T-091 · AC-6.2.4-01/02/03).
 * Veritabanı işlemi tek transaction'dır; hatada mevcut yönetim korunur.
 * Devir başarıyla yazıldıktan sonra devralana `shared/email` ile bildirim gönderilir;
 * e-posta hatası devri geri almaz.
 */
export async function transferProductManagementAction(
  product_id: string,
  expected_updated_at: string,
  _state: TransferFormState,
  form_data: FormData,
): Promise<TransferFormState> {
  await requireProgramTeam();
  const actor = await requireUser();
  const parsed = parseTransferForm(form_data);
  if (!parsed.ok) return { values: parsed.values, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok || !scope.is_program_managed) {
    return { values: parsed.data, error: E6_SCOPE_REQUIRED_ERROR };
  }

  const { data: new_ver, error } = await adminTransferProductOwnershipRpc(supabase, {
    p_product_id: product_id,
    p_target_user_id: parsed.data.target_user_id,
    p_matched_guest_member_id: parsed.data.matched_guest_member_id,
    p_expected_updated_at: expected_updated_at,
  });

  if (error?.code === "42501") {
    return { values: parsed.data, error: mapTransferPermissionError(error.hint) };
  }
  if (error?.code === "22023") {
    return { values: parsed.data, error: mapTransferInvalidError(error.hint) };
  }
  if (error) {
    console.error("[review/past-products/transfer] transfer failed:", error.code, error.hint);
    return { values: parsed.data, error: TRANSFER_ERROR };
  }
  if (!new_ver) return { values: parsed.data, error: STALE_ERROR };

  console.info("[review/past-products/transfer] ownership_transferred:", {
    product_id,
    target_user_id: parsed.data.target_user_id,
    matched_guest_member_id: parsed.data.matched_guest_member_id,
  });

  await notifyPastProductTransfer({
    product_id,
    target_user_id: parsed.data.target_user_id,
    actor_id: actor.id,
  });

  revalidateTransferPaths(product_id);
  return { success: true };
}

/**
 * Ürün yönetim devrini geri alır (T-091 · AC-6.2.4-03):
 * Devralanın `is_owner` yetkisi kaldırılır, üyeliği korunur ve önceki sahip yeniden atanır.
 */
export async function revertProductTransferAction(
  product_id: string,
  expected_updated_at: string,
): Promise<FormState> {
  await requireProgramTeam();
  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok || !scope.is_program_managed) return { error: E6_SCOPE_REQUIRED_ERROR };

  const { data: new_ver, error } = await revertProductOwnershipTransferRpc(supabase, {
    p_product_id: product_id,
    p_expected_updated_at: expected_updated_at,
  });

  if (error?.code === "42501") return { error: mapTransferPermissionError(error.hint) };
  if (error) {
    console.error("[review/past-products/transfer] revert failed:", error.code, error.hint);
    return { error: REVERT_ERROR };
  }
  if (!new_ver) return { error: STALE_ERROR };

  console.info("[review/past-products/transfer] ownership_transfer_reverted:", { product_id });

  revalidateTransferPaths(product_id);
  return { success: true };
}
