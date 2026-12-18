/**
 * T-090 hesapsız ekip üyeleri veritabanı erişimi (`marketplace.product_guest_members`,
 * `upsert_guest_member`, `remove_guest_member`, `reorder_guest_members`,
 * `set_guest_member_visibility`).
 *
 * `src/lib/database.types.ts` yalnızca Tech Lead onayıyla, `D:\Divizyon\db\` altındaki şema
 * Markdown dosyalarına göre elle güncelleneceğinden (Supabase CLI kullanılmaz) bu task'ta
 * değiştirilmez; yerel tip genişletmesi bu dosyada tutulur.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";

export type DbGuestMemberRow = {
  id: string;
  product_id: string;
  full_name: string;
  project_role: string | null;
  position: number;
  show_name_in_showcase: boolean;
  name_visibility_granted_by: string | null;
  name_visibility_granted_at: string | null;
  matched_user_id: string | null;
};

export type UpsertedGuestRow = {
  id: string;
  full_name: string;
  project_role: string | null;
  position: number;
  show_name_in_showcase: boolean;
};

type DatabaseWithGuestMembers = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Tables" | "Functions"> & {
    Tables: Database["marketplace"]["Tables"] & {
      product_guest_members: {
        Row: DbGuestMemberRow;
        Insert: Partial<DbGuestMemberRow>;
        Update: Partial<DbGuestMemberRow>;
        Relationships: [];
      };
    };
    Functions: Omit<
      Database["marketplace"]["Functions"],
      | "upsert_guest_member"
      | "remove_guest_member"
      | "reorder_guest_members"
      | "set_guest_member_visibility"
    > & {
      upsert_guest_member: {
        Args: {
          p_product_id: string;
          p_full_name: string;
          p_project_role?: string | null;
          p_guest_id?: string | null;
        };
        Returns: UpsertedGuestRow[];
      };
      remove_guest_member: {
        Args: { p_product_id: string; p_guest_id: string };
        Returns: boolean;
      };
      reorder_guest_members: {
        Args: { p_product_id: string; p_ordered_ids: string[] };
        Returns: boolean;
      };
      set_guest_member_visibility: {
        Args: { p_product_id: string; p_guest_id: string; p_show_name: boolean };
        Returns: boolean;
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  return (supabase as unknown as SupabaseClient<DatabaseWithGuestMembers>).schema("marketplace");
}

const GUEST_COLUMNS =
  "id, product_id, full_name, project_role, position, show_name_in_showcase, name_visibility_granted_by, name_visibility_granted_at, matched_user_id" as const;

export async function listGuestMembersDb(
  supabase: ServerClient,
  product_id: string,
): Promise<{ data: DbGuestMemberRow[] | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase)
    .from("product_guest_members")
    .select(GUEST_COLUMNS)
    .eq("product_id", product_id)
    .order("position", { ascending: true })
    .order("id", { ascending: true });
  return { data, error };
}

export async function upsertGuestMemberRpc(
  supabase: ServerClient,
  args: {
    p_product_id: string;
    p_full_name: string;
    p_project_role: string | null;
    p_guest_id: string | null;
  },
): Promise<{ data: UpsertedGuestRow[] | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("upsert_guest_member", args);
  return { data, error };
}

export async function removeGuestMemberRpc(
  supabase: ServerClient,
  args: { p_product_id: string; p_guest_id: string },
): Promise<{ data: boolean | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("remove_guest_member", args);
  return { data, error };
}

export async function reorderGuestMembersRpc(
  supabase: ServerClient,
  args: { p_product_id: string; p_ordered_ids: string[] },
): Promise<{ data: boolean | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("reorder_guest_members", args);
  return { data, error };
}

export async function setGuestMemberVisibilityRpc(
  supabase: ServerClient,
  args: { p_product_id: string; p_guest_id: string; p_show_name: boolean },
): Promise<{ data: boolean | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("set_guest_member_visibility", args);
  return { data, error };
}
