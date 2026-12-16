/**
 * T-086 geçmiş dönem ürünü veritabanı erişimi (`create_past_period_product`,
 * `publish_past_period_product`, `delete_past_period_draft`, `find_similar_products`) ve geçmiş dönem
 * bayrağı (`list_past_period_product_ids`, `is_past_period_product`; `product_past_periods` tablosu
 * `authenticated`'a kapalıdır, QA TS-F6.1-007/008).
 *
 * `src/lib/database.types.ts` yalnızca Tech Lead onayıyla, `D:\Divizyon\db\` altındaki şema
 * Markdown dosyalarına göre elle güncelleneceğinden (Supabase CLI kullanılmaz) bu task'ta
 * değiştirilmez; yerel tip genişletmesi bu dosyada tutulur.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { SimilarProductMatch } from "./types";

export type CreatePastProductArgs = {
  p_name: string;
  p_summary?: string | null;
  p_description?: string | null;
  p_category?: string | null;
  p_platform?: string | null;
  p_source?: string | null;
  p_slug?: string | null;
  p_partner_id?: string | null;
  p_support_email?: string | null;
  p_maturity?: string | null;
  p_video_url?: string | null;
  p_technologies?: string[];
  p_sprint_id?: number | null;
  p_period_id?: string | null;
  p_team_id?: string | null;
};

export type UpdatePastProductArgs = CreatePastProductArgs & {
  p_product_id: string;
  p_expected_updated_at: string;
};

export type CreatedPastProductRow = {
  id: string;
  updated_at: string;
};

type DatabaseWithPastProducts = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Omit<
      Database["marketplace"]["Functions"],
      | "create_past_period_product"
      | "update_past_period_product"
      | "publish_past_period_product"
      | "delete_past_period_draft"
      | "find_similar_products"
      | "list_past_period_product_ids"
      | "is_past_period_product"
      | "archive_program_managed_product"
    > & {
      create_past_period_product: {
        Args: CreatePastProductArgs;
        Returns: CreatedPastProductRow[];
      };
      update_past_period_product: {
        Args: UpdatePastProductArgs;
        Returns: string | null;
      };
      publish_past_period_product: {
        Args: { p_product_id: string; p_expected_updated_at: string };
        Returns: string | null;
      };
      delete_past_period_draft: {
        Args: { p_product_id: string; p_expected_updated_at: string };
        Returns: string | null;
      };
      find_similar_products: {
        Args: { p_name: string; p_exclude_product_id?: string | null };
        Returns: SimilarProductMatch[];
      };
      list_past_period_product_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      is_past_period_product: {
        Args: { p_product_id: string };
        Returns: boolean;
      };
      archive_program_managed_product: {
        Args: { p_product_id: string; p_updated_at: string; p_reason: string };
        Returns: string | null;
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  return (supabase as unknown as SupabaseClient<DatabaseWithPastProducts>).schema("marketplace");
}

export async function createPastPeriodProductRpc(
  supabase: ServerClient,
  args: CreatePastProductArgs,
): Promise<{ data: CreatedPastProductRow[] | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("create_past_period_product", args);
  return { data, error };
}

export async function updatePastPeriodProductRpc(
  supabase: ServerClient,
  args: UpdatePastProductArgs,
): Promise<{ data: string | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("update_past_period_product", args);
  return { data, error };
}

export async function publishPastPeriodProductRpc(
  supabase: ServerClient,
  args: { p_product_id: string; p_expected_updated_at: string },
): Promise<{ data: string | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("publish_past_period_product", args);
  return { data, error };
}

export async function deletePastPeriodDraftRpc(
  supabase: ServerClient,
  args: { p_product_id: string; p_expected_updated_at: string },
): Promise<{ data: string | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("delete_past_period_draft", args);
  return { data, error };
}

export async function findSimilarProductsRpc(
  supabase: ServerClient,
  args: { p_name: string; p_exclude_product_id?: string | null },
): Promise<{ data: SimilarProductMatch[] | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("find_similar_products", args);
  return { data, error };
}

const PAST_PERIOD_IDS_PAGE_SIZE = 1000;

/**
 * `is_past_period = true` ürün ID'leri. RPC `product_id` sırasıyla döner; PostgREST satır sınırını
 * (1.000) aşmak için sayfalanır. Yetki yoksa `42501` / `past_product_create_required`.
 */
export async function listPastPeriodProductIdsRpc(
  supabase: ServerClient,
): Promise<{ data: string[] | null; error: PostgrestError | null }> {
  const ids: string[] = [];

  for (let from = 0; ; from += PAST_PERIOD_IDS_PAGE_SIZE) {
    const { data, error } = await marketplace(supabase)
      .rpc("list_past_period_product_ids")
      .range(from, from + PAST_PERIOD_IDS_PAGE_SIZE - 1);

    if (error) return { data: null, error };
    ids.push(...(data ?? []));
    if (!data || data.length < PAST_PERIOD_IDS_PAGE_SIZE) return { data: ids, error: null };
  }
}

export async function isPastPeriodProductRpc(
  supabase: ServerClient,
  product_id: string,
): Promise<{ data: boolean | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("is_past_period_product", {
    p_product_id: product_id,
  });
  return { data, error };
}

export async function archiveProgramManagedProductRpc(
  supabase: ServerClient,
  args: { p_product_id: string; p_updated_at: string; p_reason: string },
): Promise<{ data: string | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("archive_program_managed_product", args);
  return { data, error };
}
