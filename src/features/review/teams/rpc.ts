/**
 * T-089 ekip yönetimi veritabanı erişimi (`marketplace.team_periods`, `create_team`,
 * `update_team`, `delete_team`).
 *
 * `src/lib/database.types.ts` yalnızca Tech Lead onayıyla, `D:\Divizyon\db\` altındaki şema
 * Markdown dosyalarına göre elle güncelleneceğinden (Supabase CLI kullanılmaz) bu task'ta
 * değiştirilmez; yerel tip genişletmesi bu dosyada tutulur.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";

export type TeamPeriodRow = {
  team_id: string;
  period_id: string;
};

export type CreateTeamRow = {
  id: string;
  name: string;
  is_active: boolean;
  already_exists: boolean;
};

export type UpdateTeamRow = {
  id: string | null;
  name: string | null;
  is_active: boolean | null;
  conflict_team_id: string | null;
  conflict_team_name: string | null;
};

type DatabaseWithTeamManagement = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Tables" | "Functions"> & {
    Tables: Database["marketplace"]["Tables"] & {
      team_periods: {
        Row: TeamPeriodRow;
        Insert: TeamPeriodRow;
        Update: Partial<TeamPeriodRow>;
        Relationships: [];
      };
    };
    Functions: Database["marketplace"]["Functions"] & {
      create_team: {
        Args: { p_name: string; p_is_active?: boolean; p_period_ids?: string[] };
        Returns: CreateTeamRow[];
      };
      update_team: {
        Args: {
          p_team_id: string;
          p_name: string;
          p_is_active: boolean;
          p_period_ids?: string[] | null;
        };
        Returns: UpdateTeamRow[];
      };
      delete_team: {
        Args: { p_team_id: string };
        Returns: boolean;
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  return (supabase as unknown as SupabaseClient<DatabaseWithTeamManagement>).schema("marketplace");
}

export async function listTeamPeriodLinks(
  supabase: ServerClient,
): Promise<{ data: TeamPeriodRow[] | null; error: PostgrestError | null }> {
  const rows: TeamPeriodRow[] = [];
  const page_size = 1000;

  for (let from = 0; ; from += page_size) {
    const { data, error } = await marketplace(supabase)
      .from("team_periods")
      .select("team_id, period_id")
      .order("team_id", { ascending: true })
      .order("period_id", { ascending: true })
      .range(from, from + page_size - 1);

    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if (!data || data.length < page_size) return { data: rows, error: null };
  }
}

export async function createTeamRpc(
  supabase: ServerClient,
  args: { p_name: string; p_is_active: boolean; p_period_ids: string[] },
): Promise<{ data: CreateTeamRow[] | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("create_team", args);
  return { data, error };
}

export async function updateTeamRpc(
  supabase: ServerClient,
  args: { p_team_id: string; p_name: string; p_is_active: boolean; p_period_ids: string[] },
): Promise<{ data: UpdateTeamRow[] | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("update_team", args);
  return { data, error };
}

export async function deleteTeamRpc(
  supabase: ServerClient,
  p_team_id: string,
): Promise<{ data: boolean | null; error: PostgrestError | null }> {
  const { data, error } = await marketplace(supabase).rpc("delete_team", { p_team_id });
  return { data, error };
}
