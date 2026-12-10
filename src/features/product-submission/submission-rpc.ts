/**
 * İncelemeye gönderim ve geri çekme fonksiyonları (T-014 · divizyon-veri #125, ortak dev'de).
 * İmzalar divizyon-veri `supabase/schemas/marketplace/functions/product_submission.sql`'den:
 *
 * submit_product(p_product_id uuid, p_updated_at timestamptz) → timestamptz (yeni sürüm) | null
 *   - taslak ya da yayından kaldırılmış (Veri #157), silinmemiş, sürüm eşit, ürün ekibi üyesi;
 *     tutmazsa null (hiçbir şey yazılmaz)
 *   - zorunlu alanlar, kapak + 2–8 galeri, `x-marketplace-submission-proof` başlığı; eksikse 23514
 *   - status = pending_review, submitted_at, ret alanları temizlenir; activity_log `submitted`
 * withdraw_product_submission(p_product_id uuid, p_updated_at timestamptz) → timestamptz | null
 *   - pending_review ve sürüm eşitse ilk başvuruda taslağa, daha önce yayınlanmış/kaldırılmış ürünün
 *     yeniden gönderiminde yayından kaldırıldıya döner; activity_log `withdrawn`; başlık gerekmez
 * İkisi de oturum yoksa 42501.
 *
 * TODO(T-014): Fonksiyonlar üretilen tipe (`npm run db:types`) girince yerel tip kaldırılır.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import { SUBMISSION_PROOF_HEADER } from "./submission-proof";

export type SubmissionTransitionArgs = { p_product_id: string; p_updated_at: string };

type DatabaseWithSubmissionFunctions = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & {
      submit_product: { Args: SubmissionTransitionArgs; Returns: string | null };
      withdraw_product_submission: { Args: SubmissionTransitionArgs; Returns: string | null };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  return (supabase as unknown as SupabaseClient<DatabaseWithSubmissionFunctions>).schema(
    "marketplace",
  );
}

export type TransitionResult =
  | { ok: true; updated_at: string }
  /** `null`: durum, sürüm ya da üyelik koşulu tutmadı; hiçbir şey yazılmadı. */
  | { ok: false; kind: "conflict" }
  /** 42501: oturum yok. */
  | { ok: false; kind: "unauthenticated" }
  /** 23514: gönderim koşulları (alanlar, görseller ya da bağlantı kanıtı) DB'de tutmadı. */
  | { ok: false; kind: "rejected"; error: PostgrestError }
  | { ok: false; kind: "rpc"; error: PostgrestError };

function toResult(data: string | null, error: PostgrestError | null): TransitionResult {
  if (error) {
    if (error.code === "42501") return { ok: false, kind: "unauthenticated" };
    if (error.code === "23514") return { ok: false, kind: "rejected", error };
    return { ok: false, kind: "rpc", error };
  }
  if (!data) return { ok: false, kind: "conflict" };
  return { ok: true, updated_at: data };
}

/** Gönderim: kanıt başlığı yalnızca bu çağrıya eklenir (kullanıcının oturumuyla). */
export async function callSubmitProduct(
  supabase: ServerClient,
  args: SubmissionTransitionArgs,
  proof: string,
): Promise<TransitionResult> {
  const { data, error } = await marketplace(supabase)
    .rpc("submit_product", args)
    .setHeader(SUBMISSION_PROOF_HEADER, proof);
  return toResult(data, error);
}

/** Geri çekme: başlıksız. */
export async function callWithdrawProductSubmission(
  supabase: ServerClient,
  args: SubmissionTransitionArgs,
): Promise<TransitionResult> {
  const { data, error } = await marketplace(supabase).rpc("withdraw_product_submission", args);
  return toResult(data, error);
}
