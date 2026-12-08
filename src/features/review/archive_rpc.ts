/**
 * Arşivleme ve arşivden geri alma fonksiyonları (T-024 · AC-2.5.1-03/04).
 * İmzalar Tech Lead kararından; fonksiyonlar henüz ortak dev'de ve divizyon-veri'de yok.
 *
 * archive_product(p_product_id uuid, p_updated_at timestamptz) → timestamptz (yeni sürüm) | null
 *   - yayında ve sürüm eşitse arşive alır; tutmazsa null
 *   - incelemedeki güncellemeyi kuyruktan çıkarmak bu fonksiyonun işidir (AC-2.5.1-04)
 * unarchive_product(p_product_id uuid, p_updated_at timestamptz) → timestamptz | null
 *   - arşivde ve sürüm eşitse tekrar yayına alır; tutmazsa null
 * İkisi de marketplace/products/update iznini kendisi denetler.
 *
 * TODO(T-024): Fonksiyonlar üretilen tipe (`npm run db:types`) girince yerel tip kaldırılır.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";

export type ArchiveTransition = "archive_product" | "unarchive_product";
export type ArchiveTransitionArgs = { p_product_id: string; p_updated_at: string };

type ArchiveFunction = { Args: ArchiveTransitionArgs; Returns: string | null };

type DatabaseWithArchiveFunctions = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & Record<ArchiveTransition, ArchiveFunction>;
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export function call_archive_transition(
  supabase: ServerClient,
  transition: ArchiveTransition,
  args: ArchiveTransitionArgs,
) {
  return (supabase as unknown as SupabaseClient<DatabaseWithArchiveFunctions>)
    .schema("marketplace")
    .rpc(transition, args);
}
