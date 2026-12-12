/**
 * ⚠️ TAHMİNİ İMZALAR — ürün ekibi fonksiyonları (T-010 · US-1.3.1)
 *
 * Bu fonksiyonlar veritabanında ve `lib/database.types.ts`'te HENÜZ YOK. Tech Lead'in yanıtına
 * göre (5 Ara) `divizyon-veri`'de `create_draft_product` kalıbında gelecekler: `security definer`,
 * kullanıcı içeride `auth.uid()` ile alınır, işlem kaydı (`activity_log`) aynı işlemde yazılır.
 * Uygulama `product_members` ve `activity_log` tablolarına doğrudan YAZMAZ (RLS: product_members
 * yalnızca okuma, activity_log insert kapalı).
 *
 * Fonksiyonların içindeki kurallar (Tech Lead): en az 1 üye (satır kilidiyle), aynı kişi iki kez
 * eklenemez (birincil anahtar product_id + user_id), Ürün Sahibi ayrılamaz, proje rolü zorunlu.
 *
 * Adlar Tech Lead'den: add_product_member, remove_product_member, leave_product, update_member_role.
 * Parametre adları ve dönüş tipleri TAHMİNDİR (`p_` öneki create_draft_product'tan).
 * Katılımcı listesi fonksiyonunun ADI DA TAHMİNDİR (`list_active_participants`); Tech Lead ad vermedi.
 * Liste tanımı (5 Ara, Emine: "aktif katılımcılar"): `ortak.user_roles`'ta 'program' uygulamasının
 * 'katilimci' rolü olan (divizyon-veri #9) VE `ortak.users`'ta is_active = true olan kişiler; Mentor ve
 * Program Ekibi bu rolde değildir, listeye girmez. Süzme fonksiyonun içindedir, burada yapılmaz.
 * `ortak` şeması Data API'ye açık olmadığı için liste supabase-js ile doğrudan okunamaz.
 *
 * Sahiplik devri (T-017) ortak veri #128 ile gelir. Başarı yalnızca true döndüğünde kesinleşir.
 *
 * `npm run db:types` gerçek imzaları getirince `DatabaseWithTeamFunctions` tipi ve cast silinir;
 * imza farklıysa derleyici yalnızca bu dosyayı gösterir.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import { TRANSFER_RECIPIENT_PROOF_HEADER } from "./transfer-proof";

/** TAHMİNİ: katılımcı listesi satırı. Ad ve soyad `ortak.users`'tan gelir. */
export type ActiveParticipantRow = { id: string; name: string; surname: string };

export type AddProductMemberArgs = {
  p_product_id: string;
  p_user_id: string;
  p_project_role: string;
};
export type RemoveProductMemberArgs = { p_product_id: string; p_user_id: string };
export type LeaveProductArgs = { p_product_id: string };
export type UpdateMemberRoleArgs = AddProductMemberArgs;
export type TransferOwnershipArgs = {
  p_product_id: string;
  p_new_owner_id: string;
  p_expected_owner_id: string;
};

type DatabaseWithTeamFunctions = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & {
      list_active_participants: { Args: Record<string, never>; Returns: ActiveParticipantRow[] };
      add_product_member: { Args: AddProductMemberArgs; Returns: undefined };
      remove_product_member: { Args: RemoveProductMemberArgs; Returns: undefined };
      leave_product: { Args: LeaveProductArgs; Returns: undefined };
      update_member_role: { Args: UpdateMemberRoleArgs; Returns: undefined };
      transfer_product_ownership: { Args: TransferOwnershipArgs; Returns: boolean };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  // Gerçek tipler gelince bu cast kalkar (dosya başındaki nota bakın).
  return (supabase as unknown as SupabaseClient<DatabaseWithTeamFunctions>).schema("marketplace");
}

export type TeamRpcResult = { ok: true } | { ok: false; error: PostgrestError };

function toResult({ error }: { error: PostgrestError | null }): TeamRpcResult {
  return error ? { ok: false, error } : { ok: true };
}

/** Aktif katılımcılar (Çekirdek katılımcı listesi). Ekran tarafında tek çağrı yeri: team-queries.ts. */
export async function listActiveParticipants(
  supabase: ServerClient,
): Promise<{ ok: true; data: ActiveParticipantRow[] } | { ok: false; error: PostgrestError }> {
  const { data, error } = await marketplace(supabase).rpc("list_active_participants");
  if (error) return { ok: false, error };
  return { ok: true, data: data ?? [] };
}

export async function addProductMember(
  supabase: ServerClient,
  args: AddProductMemberArgs,
): Promise<TeamRpcResult> {
  return toResult(await marketplace(supabase).rpc("add_product_member", args));
}

export async function removeProductMember(
  supabase: ServerClient,
  args: RemoveProductMemberArgs,
): Promise<TeamRpcResult> {
  return toResult(await marketplace(supabase).rpc("remove_product_member", args));
}

export async function leaveProduct(
  supabase: ServerClient,
  args: LeaveProductArgs,
): Promise<TeamRpcResult> {
  return toResult(await marketplace(supabase).rpc("leave_product", args));
}

export async function updateMemberRole(
  supabase: ServerClient,
  args: UpdateMemberRoleArgs,
): Promise<TeamRpcResult> {
  return toResult(await marketplace(supabase).rpc("update_member_role", args));
}

export async function transferOwnership(
  supabase: ServerClient,
  args: TransferOwnershipArgs,
): Promise<{ ok: true; transferred: boolean } | Extract<TeamRpcResult, { ok: false }>> {
  const { data, error } = await marketplace(supabase).rpc("transfer_product_ownership", args);
  return error ? { ok: false, error } : { ok: true, transferred: data === true };
}

/** Devir alıcısı: yalnızca yeni sahibin kimliği ve adresi (divizyon-veri #222). */
export type OwnershipTransferRecipient =
  Database["marketplace"]["Functions"]["get_ownership_transfer_recipient"]["Returns"][number];

export type OwnershipTransferRecipientResult =
  { ok: true; recipient: OwnershipTransferRecipient | null } | { ok: false; error: PostgrestError };

/**
 * Yeni sahibin adresi (T-017 · AC-1.7.2-03): yalnızca sunucu, `transfer-proof.ts`'teki kanıt başlığıyla
 * çağırır; adres istemciye hiç dönmez. Fonksiyon satırı yalnızca çağıran son devri 10 dakika içinde
 * yaptıysa, alıcı hâlâ sahipse ve aktifse döner; aksi halde 0 satır (hata değil, `recipient: null`).
 * Hatalar: `42501` oturum yok · `23514` kanıt eksik, bozuk ya da süresi geçmiş.
 */
export async function getOwnershipTransferRecipient(
  supabase: ServerClient,
  productId: string,
  proof: string,
): Promise<OwnershipTransferRecipientResult> {
  const { data, error } = await supabase
    .schema("marketplace")
    .rpc("get_ownership_transfer_recipient", { p_product_id: productId })
    .setHeader(TRANSFER_RECIPIENT_PROOF_HEADER, proof);
  if (error) return { ok: false, error };
  return { ok: true, recipient: data?.[0] ?? null };
}
