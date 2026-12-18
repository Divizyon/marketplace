import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

/*
 * Yerel tip: beğeni ve yorum nesneleri (divizyon-veri `sema/marketplace-begeni-yorum`, migration
 * 20261218210200–210400; docs/marketplace/begeni-yorum.md) henüz üretilen tipte yok. Yalnız bu
 * feature'ın kullandığı kolonlar ve izinler yazıldı (`user_id` / `author_id` istemciden yazılamaz).
 * TODO(T-152/T-154): migration dev'e uygulanıp `npm run db:types` yenilenince bu dosya silinecek,
 * çağıranlar doğrudan `createClient()` kullanacak.
 */
type EngagementTables = {
  product_likes: {
    Row: { product_id: string; user_id: string; created_at: string };
    ComputedFields: never;
    Insert: { product_id: string };
    Update: Record<string, never>;
    Relationships: [];
  };
  product_comments: {
    Row: {
      id: string;
      product_id: string;
      author_id: string;
      body: string;
      status: "pending" | "approved" | "rejected";
      reject_reason: string | null;
      reviewed_at: string | null;
      created_at: string;
      is_deleted: boolean;
    };
    ComputedFields: never;
    Insert: { product_id: string; body: string };
    Update: Record<string, never>;
    Relationships: [];
  };
};

type EngagementViews = {
  public_product_likes: {
    Row: { product_id: string | null; likes: number | null };
    ComputedFields: never;
    Relationships: [];
  };
  public_product_comments: {
    Row: {
      id: string | null;
      product_id: string | null;
      body: string | null;
      created_at: string | null;
      author_profile_user_id: string | null;
      author_name: string | null;
      author_surname: string | null;
      author_avatar_url: string | null;
    };
    ComputedFields: never;
    Relationships: [];
  };
};

type EngagementFunctions = {
  delete_own_product_comment: { Args: { p_comment_id: string }; Returns: boolean };
};

type Marketplace = Database["marketplace"];

export type EngagementDatabase = Omit<Database, "marketplace"> & {
  marketplace: Omit<Marketplace, "Tables" | "Views" | "Functions"> & {
    Tables: Marketplace["Tables"] & EngagementTables;
    Views: Marketplace["Views"] & EngagementViews;
    Functions: Marketplace["Functions"] & EngagementFunctions;
  };
};

/** Kullanıcının oturumuyla `marketplace` şeması (RLS çalışır). */
export async function engagementDb() {
  const supabase = await createClient();
  return (supabase as unknown as SupabaseClient<EngagementDatabase>).schema("marketplace");
}
