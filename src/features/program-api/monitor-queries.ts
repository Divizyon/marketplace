import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";

/**
 * Yönetim ekranı okuması (T-082 · AC-5.1.4): son başarılı aktarım ve son hatalar.
 * Program Ekibi'nin oturumuyla okunur; RLS `marketplace.api_request_log`'u yalnızca Program
 * Ekibi'ne açar (SQL taslağı: PR CU-z8r3feb5ef). Hata metni ekrana taşınmaz (DESIGN.md · Boş
 * durum, yükleniyor, hata); yalnızca zaman, uç nokta ve durum kodu.
 * TODO: tablo divizyon-veri'de birleşince `npm run db:types` ile üretilen tiplere geç.
 */

export const RECENT_ERROR_LIMIT = 20;

export type TransferError = { created_at: string; endpoint: string; status: number };
export type TransferStatus = { last_success_at: string | null; errors: TransferError[] };

type QueryResult<T> = { data: T | null; error: { message: string } | null };
type Query<T> = PromiseLike<QueryResult<T>> & {
  eq(column: string, value: unknown): Query<T>;
  gte(column: string, value: unknown): Query<T>;
  order(column: string, options: { ascending: boolean }): Query<T>;
  limit(count: number): Query<T>;
};
type UntypedFrom = { from(table: string): { select<T>(columns: string): Query<T> } };

export async function get_transfer_status(): Promise<Result<TransferStatus>> {
  await requireProgramTeam();
  const supabase = await createClient();
  // Üretilmiş tiplerde bu tablo henüz yok (bkz. yukarıdaki TODO).
  const db = supabase.schema("marketplace") as unknown as UntypedFrom;

  const [success, errors] = await Promise.all([
    db
      .from("api_request_log")
      .select<{ created_at: string }[]>("created_at")
      .eq("status", 200)
      .order("created_at", { ascending: false })
      .limit(1),
    db
      .from("api_request_log")
      .select<TransferError[]>("created_at, endpoint, status")
      .gte("status", 400)
      .order("created_at", { ascending: false })
      .limit(RECENT_ERROR_LIMIT),
  ]);
  if (success.error || errors.error) {
    console.error(
      "[program-api] transfer_status_failed:",
      success.error?.message ?? errors.error?.message,
    );
    return fail("Aktarım durumu yüklenemedi.");
  }
  return ok({
    last_success_at: success.data?.[0]?.created_at ?? null,
    errors: errors.data ?? [],
  });
}
