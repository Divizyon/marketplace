import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";

/**
 * Ekip sayfası nesnelerinin yerel tipleri (divizyon-veri #257, T-117; sözleşme
 * `docs/marketplace/ekip-sayfasi.md`). Üretilen tipte henüz yoklar.
 * TODO(T-118): `npm run db:types` yenilenince bu dosya silinir, çağıranlar `supabase.schema` kullanır.
 */
type View<Row> = { Row: Row; Relationships: [] };

type TeamViews = {
  public_teams: View<{
    id: string | null;
    slug: string | null;
    name: string | null;
    logo_path: string | null;
    cover_path: string | null;
    story: string | null;
    is_active: boolean | null;
    product_count: number | null;
  }>;
  public_team_periods: View<{
    team_id: string | null;
    team_slug: string | null;
    period_id: string | null;
    period_name: string | null;
    starts_on: string | null;
    ends_on: string | null;
    product_count: number | null;
    member_count: number | null;
  }>;
  public_team_maturity: View<{
    team_id: string | null;
    team_slug: string | null;
    maturity: string | null;
    label: string | null;
    position: number | null;
    product_count: number | null;
  }>;
  public_team_technologies: View<{
    team_id: string | null;
    team_slug: string | null;
    technology_code: string | null;
    label: string | null;
    position: number | null;
    product_count: number | null;
  }>;
  public_team_members: View<{
    team_id: string | null;
    team_slug: string | null;
    profile_user_id: string | null;
    name: string | null;
    surname: string | null;
    avatar_url: string | null;
    display_name: string | null;
  }>;
  public_products: View<
    Database["marketplace"]["Views"]["public_products"]["Row"] & { team_slug: string | null }
  >;
};

type TeamRow = Database["marketplace"]["Tables"]["teams"]["Row"] & {
  slug: string | null;
  logo_path: string | null;
  cover_path: string | null;
  story: string | null;
};

type ActivityRow = {
  id: number;
  team_id: string;
  actor_id: string;
  action: string;
  details: unknown;
  created_at: string;
};

type TeamTables = {
  teams: { Row: TeamRow; Insert: never; Update: never; Relationships: [] };
  team_activity_log: { Row: ActivityRow; Insert: never; Update: never; Relationships: [] };
};

type TeamFunctions = {
  update_team_identity: {
    Args: {
      p_team_id: string;
      p_expected_updated_at: string;
      p_logo_path: string | null;
      p_cover_path: string | null;
      p_story: string | null;
    };
    /** `null`: kayıt arada değişmiş, hiçbir şey yazılmadı. */
    Returns: string | null;
  };
  remove_team_identity_content: {
    Args: { p_team_id: string; p_fields: string[]; p_reason?: string | null };
    Returns: boolean;
  };
};

type Marketplace = Database["marketplace"];

type DatabaseWithTeams = Omit<Database, "marketplace"> & {
  marketplace: Omit<Marketplace, "Tables" | "Views" | "Functions"> & {
    Tables: Omit<Marketplace["Tables"], keyof TeamTables> & TeamTables;
    Views: Omit<Marketplace["Views"], keyof TeamViews> & TeamViews;
    Functions: Omit<Marketplace["Functions"], keyof TeamFunctions> & TeamFunctions;
  };
};

/** `marketplace` şeması, ekip sayfası nesneleriyle birlikte. */
export function team_schema(supabase: Awaited<ReturnType<typeof createClient>>) {
  return (supabase as unknown as SupabaseClient<DatabaseWithTeams>).schema("marketplace");
}
