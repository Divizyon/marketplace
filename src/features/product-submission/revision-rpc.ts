/**
 * Revizyon fonksiyonları (T-006 · US-1.1.5). İmzalar `lib/database.types.ts`'ten gelir
 * (`npm run db:types`, Tech Lead'in divizyon-veri PR'ı). Hepsi `security definer`; kullanıcı içeride
 * `auth.uid()` ile alınır, ürün ekibi üyeliği ve ürünün yayında olması fonksiyonun içinde de
 * denetlenir. Uygulama `product_revisions`, `products` ve `product_technologies`'e doğrudan YAZMAZ.
 *
 * save_product_revision(p_product_id, p_revision_updated_at, p_changes) → { revision_id, updated_at }[]
 *   - null sürüm = "açık revizyon yok" koşulu (yeni draft açılır); dolu sürüm = draft revizyonun
 *     `updated_at`'i eşit olmalı, `changes` tamamen değiştirilir
 *   - koşul tutmazsa boş sonuç (satır yok) → çakışma
 * submit_product_revision(p_revision_id, p_updated_at) → yeni updated_at; koşul tutmazsa null
 * withdraw_product_revision(p_revision_id) → boolean; aynı anda karar verildiyse false
 * set_product_maturity(p_product_id, p_maturity, p_updated_at) → ürünün yeni updated_at'i
 *   - p_maturity null: seviye kaldırılır
 *   - ürünün `updated_at`'ine koşullu (Ö-2, Tech Lead); koşul tutmazsa null → çakışma
 *
 * Tech Lead teyitli (5 Ara): koşul tutmazsa hata yok, null/boş sonuç (withdraw'da false) döner.
 * Hata yalnızca üç durumda: 42501 oturum yok, 22023 geçersiz `changes` (görsel listesi dahil:
 * kayıtta biçim/dosya, gönderimde 1 kapak ve 2–8 galeri · T-008), 23514 olgunlukta
 * bağlantısız "Yayında" (setPublishedMaturity kilit mesajına eşler). Diğerleri "rpc" türüne düşer.
 *
 * apply_product_revision(p_revision_id): iç fonksiyon; üretilen tiplerde görünse de uygulama ASLA
 *   çağırmaz. TODO(T-020): Program Ekibi'nin onayı bu fonksiyonu çağırır; yalnızca `changes`'teki
 *   anahtarlar yazılır.
 */
import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { RevisionChanges } from "@/shared/revision/revision-fields";
import type { RevisionVersion } from "./revision-types";

type MarketplaceFunctions = Database["marketplace"]["Functions"];

/** Uygulamanın çağırdığı fonksiyonlar; `apply_product_revision` bilerek dışarıda. */
type RevisionFunction =
  | "save_product_revision"
  | "submit_product_revision"
  | "withdraw_product_revision"
  | "set_product_maturity";

/** null gidebilen argümanlar (rpc.ts'teki `WithNullableFields` kalıbı). */
type NullableArg = "p_revision_updated_at" | "p_maturity";

type WithNullableArgs<T> = { [K in keyof T]: K extends NullableArg ? T[K] | null : T[K] };

type RevisionArgs<F extends RevisionFunction> = WithNullableArgs<MarketplaceFunctions[F]["Args"]>;

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function callRevisionRpc<F extends RevisionFunction>(
  supabase: ServerClient,
  fn: F,
  args: RevisionArgs<F>,
) {
  // Postgres fonksiyon argümanları null bilgisi taşımaz, gen types non-null yazar. İlk kayıtta
  // p_revision_updated_at (açık revizyon yok) ve seviye kaldırılınca p_maturity null gider.
  return supabase.schema("marketplace").rpc(fn, args as MarketplaceFunctions[F]["Args"]);
}

export type RevisionRpcResult<T> =
  | { ok: true; data: T }
  /** Koşul tutmadı: sürüm, durum, üyelik ya da ürünün yayında olması. */
  | { ok: false; kind: "conflict" }
  | { ok: false; kind: "rpc"; error: PostgrestError };

/**
 * Taslak revizyonu kaydeder. `currentUpdatedAt = null`: açık revizyon yok, yeni draft açılır.
 * `changes` olduğu gibi gider (olmayan anahtar = değişmedi).
 */
export async function saveProductRevision(
  supabase: ServerClient,
  productId: string,
  currentUpdatedAt: string | null,
  changes: RevisionChanges,
): Promise<RevisionRpcResult<RevisionVersion>> {
  const { data, error } = await callRevisionRpc(supabase, "save_product_revision", {
    p_product_id: productId,
    p_revision_updated_at: currentUpdatedAt,
    p_changes: changes as Json,
  });
  if (error) return { ok: false, kind: "rpc", error };
  const row = data?.[0];
  if (!row) return { ok: false, kind: "conflict" };
  return { ok: true, data: { id: row.revision_id, updated_at: row.updated_at } };
}

/** draft → pending. Yeni sürümü döner. */
export async function submitProductRevision(
  supabase: ServerClient,
  revision: RevisionVersion,
): Promise<RevisionRpcResult<RevisionVersion>> {
  const { data, error } = await callRevisionRpc(supabase, "submit_product_revision", {
    p_revision_id: revision.id,
    p_updated_at: revision.updated_at,
  });
  if (error) return { ok: false, kind: "rpc", error };
  // Üretilen tip `string` der; koşul tutmazsa fonksiyon `null` döner.
  const updatedAt: string | null = data;
  if (!updatedAt) return { ok: false, kind: "conflict" };
  return { ok: true, data: { id: revision.id, updated_at: updatedAt } };
}

/** pending → withdrawn. Aynı anda karar verildiyse çakışma. Durum koşulu yeterli, sürüm yok. */
export async function withdrawProductRevision(
  supabase: ServerClient,
  revisionId: string,
): Promise<RevisionRpcResult<null>> {
  const { data, error } = await callRevisionRpc(supabase, "withdraw_product_revision", {
    p_revision_id: revisionId,
  });
  if (error) return { ok: false, kind: "rpc", error };
  if (data !== true) return { ok: false, kind: "conflict" };
  return { ok: true, data: null };
}

/**
 * Yayındaki üründe olgunluk seviyesi, incelemesiz. Ürünün `updated_at`'ine koşullu (Ö-2); ürünün
 * yeni `updated_at`'ini döner.
 */
export async function setProductMaturity(
  supabase: ServerClient,
  productId: string,
  maturity: string | null,
  productUpdatedAt: string,
): Promise<RevisionRpcResult<string>> {
  const { data, error } = await callRevisionRpc(supabase, "set_product_maturity", {
    p_product_id: productId,
    p_maturity: maturity,
    p_updated_at: productUpdatedAt,
  });
  if (error) return { ok: false, kind: "rpc", error };
  // Üretilen tip `string` der; koşul tutmazsa fonksiyon `null` döner.
  const updatedAt: string | null = data;
  if (!updatedAt) return { ok: false, kind: "conflict" };
  return { ok: true, data: updatedAt };
}
