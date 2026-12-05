/**
 * ⚠️ TAHMİNİ İMZA — Tech Lead'in divizyon-veri PR'ı gelince db:types ile doğrulanacak.
 *
 * Revizyon fonksiyonları (T-006 · US-1.1.5) veritabanında ve `lib/database.types.ts`'te HENÜZ YOK.
 * Adlar, parametreler ve dönüş tipleri öneridir (repo dışı not: changes-bicimi.md, "Uygulamanın
 * beklediği fonksiyonlar"). Hepsi `security definer` beklenir; kullanıcı içeride `auth.uid()` ile
 * alınır, ürün ekibi üyeliği ve ürünün yayında olması fonksiyonun içinde de denetlenir. Uygulama
 * `product_revisions`, `products` ve `product_technologies`'e doğrudan YAZMAZ.
 *
 * save_product_revision(p_product_id uuid, p_revision_updated_at timestamptz | null, p_changes jsonb)
 *   → table(revision_id uuid, updated_at timestamptz)
 *   - null sürüm = "açık revizyon yok" koşulu (yeni draft açılır); dolu sürüm = draft revizyonun
 *     `updated_at`'i eşit olmalı, `changes` tamamen değiştirilir
 *   - koşul tutmazsa boş sonuç (satır yok) → çakışma
 * submit_product_revision(p_revision_id uuid, p_updated_at timestamptz) → timestamptz | null
 *   - draft → pending; koşul tutmazsa null
 * withdraw_product_revision(p_revision_id uuid) → boolean
 *   - pending → withdrawn (son durum, decided_at); aynı anda karar verildiyse false
 * set_product_maturity(p_product_id uuid, p_maturity text | null) → timestamptz | null
 *   - p_maturity null: seviye kaldırılır
 *   - yayındaki üründe olgunluk anında yazılır; koşul tutmazsa null
 *   - set_product_maturity sürüm koşulu almıyor; aynı anda iki seçimde son kayıt geçerli.
 *     Tech Lead'e soruldu.
 *
 * apply_product_revision(p_revision_id uuid): iç fonksiyon, uygulama çağırmaz.
 *   TODO(T-020): Program Ekibi'nin onayı bu fonksiyonu çağırır; yalnızca `changes`'teki anahtarlar yazılır.
 *
 * Tahmini tipler YALNIZCA bu dosyada (`ExpectedRevisionFunctions`). `npm run db:types` gerçek
 * imzaları getirince bu tip ve `marketplace()` içindeki cast silinir; imza farklıysa derleyici
 * yalnızca bu dosyayı gösterir.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { RevisionChanges, RevisionVersion } from "./revision-types";

type ExpectedRevisionFunctions = {
  save_product_revision: {
    Args: { p_product_id: string; p_revision_updated_at: string | null; p_changes: Json };
    Returns: { revision_id: string; updated_at: string }[];
  };
  submit_product_revision: {
    Args: { p_revision_id: string; p_updated_at: string };
    Returns: string | null;
  };
  withdraw_product_revision: {
    Args: { p_revision_id: string };
    Returns: boolean;
  };
  set_product_maturity: {
    Args: { p_product_id: string; p_maturity: string | null };
    Returns: string | null;
  };
};

type DatabaseWithRevisionFunctions = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & ExpectedRevisionFunctions;
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  // Gerçek tipler gelince bu cast kalkar (dosya başındaki nota bakın).
  return (supabase as unknown as SupabaseClient<DatabaseWithRevisionFunctions>).schema(
    "marketplace",
  );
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
  const { data, error } = await marketplace(supabase).rpc("save_product_revision", {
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
  const { data, error } = await marketplace(supabase).rpc("submit_product_revision", {
    p_revision_id: revision.id,
    p_updated_at: revision.updated_at,
  });
  if (error) return { ok: false, kind: "rpc", error };
  if (!data) return { ok: false, kind: "conflict" };
  return { ok: true, data: { id: revision.id, updated_at: data } };
}

/** pending → withdrawn. Aynı anda karar verildiyse çakışma. */
export async function withdrawProductRevision(
  supabase: ServerClient,
  revisionId: string,
): Promise<RevisionRpcResult<null>> {
  const { data, error } = await marketplace(supabase).rpc("withdraw_product_revision", {
    p_revision_id: revisionId,
  });
  if (error) return { ok: false, kind: "rpc", error };
  if (data !== true) return { ok: false, kind: "conflict" };
  return { ok: true, data: null };
}

/** Yayındaki üründe olgunluk seviyesi, incelemesiz. Ürünün yeni `updated_at`'ini döner. */
export async function setProductMaturity(
  supabase: ServerClient,
  productId: string,
  maturity: string | null,
): Promise<RevisionRpcResult<string>> {
  const { data, error } = await marketplace(supabase).rpc("set_product_maturity", {
    p_product_id: productId,
    p_maturity: maturity,
  });
  if (error) return { ok: false, kind: "rpc", error };
  if (!data) return { ok: false, kind: "conflict" };
  return { ok: true, data };
}
