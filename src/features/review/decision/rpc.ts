/**
 * Program Ekibi karar fonksiyonları (T-020 · divizyon-veri #129, T-021 · #130).
 * İmzalar divizyon-veri `supabase/schemas/marketplace/functions/product_approval.sql` (@ 319ffac)
 * ve `product_rejection.sql` (@ 4a5c1fc) dosyalarındandır:
 *
 * publish_product(p_product_id uuid, p_updated_at timestamptz, p_partner_approved boolean) → timestamptz | null
 * approve_product_revision(p_revision_id uuid, p_updated_at timestamptz, p_partner_approved boolean) → timestamptz | null
 *   - onay: `x-marketplace-approval-proof` başlığı gerekir (proof.ts)
 * reject_product(p_product_id uuid, p_updated_at timestamptz, p_reason text, p_rejected_fields text[]) → timestamptz | null
 * reject_product_revision(p_revision_id uuid, p_updated_at timestamptz, p_reason text, p_rejected_fields text[]) → timestamptz | null
 *   - ret: başlık yok
 *
 * Dönüşler: yeni sürüm metni | null (yetki, durum ya da sürüm tutmadı; hiçbir şey yazılmadı).
 * Hatalar: 42501 + hint 'own_team_product' kendi ekibinin ürünü (divizyon-veri #196) · 42501 (hint'siz)
 * oturum yok · 22023 partner onayı (onay) ya da gerekçe/alan (ret) · 23514 yayın
 * koşulları ya da kanıt (onay).
 *
 * TODO(T-020/T-021): Fonksiyonlar dev'e uygulanıp üretilen tipe (`npm run db:types`) girince yerel
 * tip kaldırılır.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import { APPROVAL_PROOF_HEADER } from "./proof";

export type PublishProductArgs = {
  p_product_id: string;
  p_updated_at: string;
  p_partner_approved: boolean;
};
export type ApproveProductRevisionArgs = {
  p_revision_id: string;
  p_updated_at: string;
  p_partner_approved: boolean;
};
export type RejectProductArgs = {
  p_product_id: string;
  p_updated_at: string;
  p_reason: string;
  p_rejected_fields: string[] | null;
};
export type RejectProductRevisionArgs = {
  p_revision_id: string;
  p_updated_at: string;
  p_reason: string;
  p_rejected_fields: string[] | null;
};
export type NotificationRecipient = {
  user_id: string;
  email: string;
  name: string;
  surname: string;
};
export type GetProductNotificationRecipientsArgs = {
  p_product_id: string;
};

type DecisionFunctions = {
  publish_product: { Args: PublishProductArgs; Returns: string | null };
  approve_product_revision: { Args: ApproveProductRevisionArgs; Returns: string | null };
  reject_product: { Args: RejectProductArgs; Returns: string | null };
  reject_product_revision: { Args: RejectProductRevisionArgs; Returns: string | null };
  get_product_notification_recipients: {
    Args: GetProductNotificationRecipientsArgs;
    Returns: NotificationRecipient[];
  };
};

type DatabaseWithDecisionFunctions = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    // Üretilen RPC tipleri, SQL imzasındaki geçerli null argümanları ve sonuçları içermez.
    Functions: Omit<Database["marketplace"]["Functions"], keyof DecisionFunctions> &
      DecisionFunctions;
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  return (supabase as unknown as SupabaseClient<DatabaseWithDecisionFunctions>).schema(
    "marketplace",
  );
}

export type DecisionResult =
  | { ok: true; updated_at: string }
  /** `null`: yetki, durum ya da sürüm tutmadı; hiçbir şey yazılmadı. */
  | { ok: false; kind: "conflict" }
  /** 42501 + hint 'own_team_product': karar anında çağıran ürünün ekibinde (PO 10 Ara). */
  | { ok: false; kind: "own_team_product" }
  /** 42501 (hint'siz): oturum yok. */
  | { ok: false; kind: "unauthenticated" }
  /** 22023: onayda partner onayı eksik; retde gerekçe ya da işaretli alanlar geçersiz. */
  | { ok: false; kind: "invalid_parameter"; error: PostgrestError }
  /** 23514: yayın koşulları (alanlar, görseller, bağlantı) ya da bağlantı kanıtı DB'de tutmadı. */
  | { ok: false; kind: "not_publishable"; error: PostgrestError }
  | { ok: false; kind: "rpc"; error: PostgrestError };

export function to_decision_result(
  data: string | null,
  error: PostgrestError | null,
): DecisionResult {
  if (error) {
    // Hint önce: aksi halde kendi ekibinin ürünü "oturum sona erdi" gibi gösterilir.
    if (error.code === "42501" && error.hint === "own_team_product") {
      return { ok: false, kind: "own_team_product" };
    }
    if (error.code === "42501") return { ok: false, kind: "unauthenticated" };
    if (error.code === "22023") return { ok: false, kind: "invalid_parameter", error };
    if (error.code === "23514") return { ok: false, kind: "not_publishable", error };
    return { ok: false, kind: "rpc", error };
  }
  if (!data) return { ok: false, kind: "conflict" };
  return { ok: true, updated_at: data };
}

/** İlk yayın: kanıt başlığı yalnızca bu çağrıya eklenir (kullanıcının oturumuyla). */
export async function call_publish_product(
  supabase: ServerClient,
  args: PublishProductArgs,
  proof: string,
): Promise<DecisionResult> {
  const { data, error } = await marketplace(supabase)
    .rpc("publish_product", args)
    .setHeader(APPROVAL_PROOF_HEADER, proof);
  return to_decision_result(data, error);
}

/** Revizyon onayı: kanıt başlığı yalnızca bu çağrıya eklenir. */
export async function call_approve_product_revision(
  supabase: ServerClient,
  args: ApproveProductRevisionArgs,
  proof: string,
): Promise<DecisionResult> {
  const { data, error } = await marketplace(supabase)
    .rpc("approve_product_revision", args)
    .setHeader(APPROVAL_PROOF_HEADER, proof);
  return to_decision_result(data, error);
}

/** Başvuru reddi: başlıksız. */
export async function call_reject_product(
  supabase: ServerClient,
  args: RejectProductArgs,
): Promise<DecisionResult> {
  const { data, error } = await marketplace(supabase).rpc("reject_product", args);
  return to_decision_result(data, error);
}

/** Revizyon reddi: başlıksız. */
export async function call_reject_product_revision(
  supabase: ServerClient,
  args: RejectProductRevisionArgs,
): Promise<DecisionResult> {
  const { data, error } = await marketplace(supabase).rpc("reject_product_revision", args);
  return to_decision_result(data, error);
}

export type NotificationRecipientsResult =
  | { ok: true; recipients: NotificationRecipient[] }
  | { ok: false; error: PostgrestError };

/**
 * Bildirim alıcıları: yalnızca sunucunun `purpose: "recipients"` kanıt başlığıyla çağrılır.
 * Adresler istemciye hiç dönmez.
 */
export async function call_get_product_notification_recipients(
  supabase: ServerClient,
  product_id: string,
  proof: string,
): Promise<NotificationRecipientsResult> {
  const { data, error } = await marketplace(supabase)
    .rpc("get_product_notification_recipients", { p_product_id: product_id })
    .setHeader(APPROVAL_PROOF_HEADER, proof);
  if (error) return { ok: false, error };
  return { ok: true, recipients: Array.isArray(data) ? data : [] };
}
