/**
 * T-091 yönetim devri ve geri alma veritabanı erişimi (`list_transfer_candidates`,
 * `admin_transfer_product_ownership`, `revert_product_ownership_transfer`).
 *
 * `src/lib/database.types.ts` yalnızca Tech Lead onayıyla, `D:\Divizyon\db\` altındaki şema
 * Markdown dosyalarına göre elle güncelleneceğinden (Supabase CLI kullanılmaz) bu task'ta
 * değiştirilmez; yerel tip genişletmesi bu dosyada tutulur.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { TransferCandidate } from "./types";

type DatabaseWithTransfer = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Omit<
      Database["marketplace"]["Functions"],
      | "list_transfer_candidates"
      | "admin_transfer_product_ownership"
      | "revert_product_ownership_transfer"
    > & {
      list_transfer_candidates: {
        Args: Record<string, never>;
        Returns: TransferCandidate[];
      };
      admin_transfer_product_ownership: {
        Args: {
          p_product_id: string;
          p_target_user_id: string;
          p_matched_guest_member_id?: string | null;
          p_expected_updated_at?: string | null;
        };
        Returns: string | null;
      };
      revert_product_ownership_transfer: {
        Args: {
          p_product_id: string;
          p_expected_updated_at: string;
        };
        Returns: string | null;
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  return (supabase as unknown as SupabaseClient<DatabaseWithTransfer>).schema("marketplace");
}

export async function listTransferCandidatesRpc(
  supabase: ServerClient,
): Promise<{ data: TransferCandidate[] | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("list_transfer_candidates");
  return { data, error };
}

export async function adminTransferProductOwnershipRpc(
  supabase: ServerClient,
  args: {
    p_product_id: string;
    p_target_user_id: string;
    p_matched_guest_member_id: string | null;
    p_expected_updated_at: string;
  },
): Promise<{ data: string | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("admin_transfer_product_ownership", args);
  return { data, error };
}

export async function revertProductOwnershipTransferRpc(
  supabase: ServerClient,
  args: { p_product_id: string; p_expected_updated_at: string },
): Promise<{ data: string | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc(
    "revert_product_ownership_transfer",
    args,
  );
  return { data, error };
}

export const TRANSFER_RECIPIENT_PROOF_HEADER = "x-marketplace-approval-proof";

export type OwnershipTransferRecipient =
  Database["marketplace"]["Functions"]["get_ownership_transfer_recipient"]["Returns"][number];

export type OwnershipTransferRecipientResult =
  | { ok: true; recipient: OwnershipTransferRecipient | null }
  | { ok: false; error: PostgrestError };

/**
 * Devir alıcısının e-posta adresi (T-091): yalnızca sunucu kanıtıyla okunur, istemciye hiç dönmez.
 */
export async function getOwnershipTransferRecipientRpc(
  supabase: ServerClient,
  product_id: string,
  proof: string,
): Promise<OwnershipTransferRecipientResult> {
  const { data, error } = await supabase
    .schema("marketplace")
    .rpc("get_ownership_transfer_recipient", { p_product_id: product_id })
    .setHeader(TRANSFER_RECIPIENT_PROOF_HEADER, proof);
  if (error) return { ok: false, error };
  return { ok: true, recipient: data?.[0] ?? null };
}
