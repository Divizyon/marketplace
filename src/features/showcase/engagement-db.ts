import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { createClient, createPublicClient } from "@/lib/supabase/server";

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
    /*
     * #305 sözleşmesi: son 24 saatte 10 yorumu aşan ekleme SQLSTATE 54000, hint
     * `comment_daily_limit` ile reddedilir (iletişim isteğindeki `recipient_daily_limit` kalıbı).
     */
    Insert: { product_id: string; body: string };
    Update: Record<string, never>;
    Relationships: [];
  };
};

type EngagementViews = {
  // T-163 (divizyon-veri #339): İstatistikler sayaçları.
  public_showcase_people: {
    Row: { participants: number | null; mentors: number | null; teams: number | null };
    ComputedFields: never;
    Relationships: [];
  };
  public_product_saves_30d: {
    Row: { product_id: string | null; saves_30d: number | null };
    ComputedFields: never;
    Relationships: [];
  };
  public_product_collection_adds_30d: {
    Row: { product_id: string | null; collection_adds_30d: number | null };
    ComputedFields: never;
    Relationships: [];
  };
  // divizyon-veri `sema/marketplace-trend-ziyaretleri`: Trendler'in haftalık karşılaştırması.
  public_product_view_trends: {
    Row: {
      product_id: string | null;
      views_7d: number | null;
      views_prev_7d: number | null;
      views_30d_week_ago: number | null;
    };
    ComputedFields: never;
    Relationships: [];
  };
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
  /** T-163: yalnız Yayında ürün sayılır; sayıldıysa `true`. */
  record_product_save: { Args: { p_product_id: string }; Returns: boolean };
  delete_own_product_comment: { Args: { p_comment_id: string }; Returns: boolean };
  /*
   * #305 sözleşmesi: Program Ekibi kararı. `pending` ve `approved` yorumda çalışır; `approved` →
   * `rejected` yorumu ürün sayfasından kaldırır. Dönüş `reviewed_at`; yorum artık bu durumlarda
   * değilse ya da silinmişse `null`. 42501: `product_comments/moderate` izni yok; 22023: geçersiz
   * karar, onayla gerekçe ya da 500 karakteri aşan gerekçe.
   */
  review_product_comment: {
    Args: { p_comment_id: string; p_decision: string; p_reason?: string | null };
    Returns: string | null;
  };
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

/** Oturumsuz herkese açık `marketplace` şeması (`"use cache"` fonksiyonları için). */
export async function publicEngagementDb() {
  const supabase = await createPublicClient();
  return (supabase as unknown as SupabaseClient<EngagementDatabase>).schema("marketplace");
}
