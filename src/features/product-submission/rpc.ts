/**
 * ⚠️ İmza divizyon-veri #3 (functions/draft_product.sql); o PR birleşince db:types ile doğrulanacak.
 *
 * Fonksiyonlar veritabanında ve `lib/database.types.ts`'te HENÜZ YOK. İkisi de `security definer`;
 * kullanıcıyı içeride `auth.uid()` ile alır, kullanıcı parametresi yoktur.
 *
 * create_draft_product(p_name, p_summary, p_description, p_category, p_platform, p_source, p_slug,
 *   p_partner_id, p_technologies text[], p_id uuid default null)
 *   returns table (id uuid, updated_at timestamptz)
 *   Ürünü, etiketleri, oluşturanın Ürün Sahibi satırını ve 'created' işlem kaydını birlikte yazar.
 *   Aynı `p_id` ile tekrar çağrılırsa (yanıt kaybolup tekrar basıldıysa) aynı ürünü döner.
 *
 * update_draft_product(p_id, p_updated_at, <aynı alanlar>, p_technologies) returns timestamptz
 *   Alanları ve etiketleri tek çağrıda yazar, yeni `updated_at`'i döner. Koşul (durum draft ya da
 *   unpublished · AC-2.5.2-01, silinmemiş, sürüm eşit, ürün ekibi üyeliği) tutmazsa `null` döner.
 *   5'ten fazla etikette 23514 (check_violation) döner.
 *
 * `npm run db:types` gerçek imzaları getirince `DatabaseWithDraftProductFunctions` tipi ve cast
 * silinir; imza farklıysa derleyici yalnızca bu dosyayı gösterir.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { DraftVersion, ProductDraft } from "./types";

/** Ürün alanları: `p_` önekli, ProductDraft alanlarıyla birebir. */
type DraftProductFieldArgs = {
  p_name: string | null;
  p_summary: string | null;
  p_description: string | null;
  p_category: string | null;
  p_platform: string | null;
  p_source: string | null;
  p_slug: string | null;
  p_partner_id: string | null;
  p_technologies: string[];
};

export type CreateDraftProductArgs = DraftProductFieldArgs & { p_id?: string | null };

export type UpdateDraftProductArgs = DraftProductFieldArgs & { p_id: string; p_updated_at: string };

type DatabaseWithDraftProductFunctions = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: {
      create_draft_product: {
        Args: CreateDraftProductArgs;
        Returns: { id: string; updated_at: string }[];
      };
      update_draft_product: {
        Args: UpdateDraftProductArgs;
        Returns: string | null;
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  // Gerçek tipler gelince bu cast kalkar (dosya başındaki nota bakın).
  return (supabase as unknown as SupabaseClient<DatabaseWithDraftProductFunctions>).schema(
    "marketplace",
  );
}

function toFieldArgs(draft: ProductDraft): DraftProductFieldArgs {
  return {
    p_name: draft.name,
    p_summary: draft.summary,
    p_description: draft.description,
    p_category: draft.category,
    p_platform: draft.platform,
    p_source: draft.source,
    p_slug: draft.slug,
    p_partner_id: draft.partner_id,
    p_technologies: draft.technologies,
  };
}

export type DraftProductResult =
  | { ok: true; data: DraftVersion }
  /** update_draft_product `null` döndü: durum, silinme, sürüm ya da üyelik koşulu tutmadı. */
  | { ok: false; kind: "conflict" }
  | { ok: false; kind: "rpc"; error: PostgrestError | null };

/** Yeni taslak. `id` formun ilk açılışında sunucuda üretilir; tekrar çağrı aynı ürünü döner. */
export async function createDraftProduct(
  supabase: ServerClient,
  id: string,
  draft: ProductDraft,
): Promise<DraftProductResult> {
  const { data, error } = await marketplace(supabase).rpc("create_draft_product", {
    ...toFieldArgs(draft),
    p_id: id,
  });
  if (error) return { ok: false, kind: "rpc", error };
  const row = data?.[0];
  if (!row) return { ok: false, kind: "rpc", error: null };
  return { ok: true, data: { id: row.id, updated_at: row.updated_at } };
}

/** Mevcut taslak: alanlar ve etiketler tek çağrıda; sürüm yalnızca fonksiyonun dönüşünden gelir. */
export async function updateDraftProduct(
  supabase: ServerClient,
  current: DraftVersion,
  draft: ProductDraft,
): Promise<DraftProductResult> {
  const { data, error } = await marketplace(supabase).rpc("update_draft_product", {
    ...toFieldArgs(draft),
    p_id: current.id,
    p_updated_at: current.updated_at,
  });
  if (error) return { ok: false, kind: "rpc", error };
  if (!data) return { ok: false, kind: "conflict" };
  return { ok: true, data: { id: current.id, updated_at: data } };
}
