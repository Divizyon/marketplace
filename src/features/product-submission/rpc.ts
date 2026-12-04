/**
 * ⚠️ TAHMİNİ İMZA — marketplace.create_draft_product
 *
 * Bu fonksiyon veritabanında ve `lib/database.types.ts`'te HENÜZ YOK (Functions boş). Şema belgesi
 * v1'e göre ürünü, oluşturanın `is_owner = true` satırını ve activity_log 'created' kaydını birlikte
 * yazar ve ürün id'sini döner; parametreleri belli değil. Aşağıdaki Args bu PR'da TAHMİN edildi.
 *
 * `npm run db:types` gerçek imzayı getirince:
 *  1) `DatabaseWithCreateDraftProduct` tipi ve cast silinir,
 *  2) `createClient()`'ın kendi tipiyle `rpc("create_draft_product", …)` çağrılır,
 *  3) imza farklıysa derleyici bu dosyayı gösterir; yalnızca burası düzeltilir.
 *
 * Şema ekibine öneriler (PR açıklamasında da var):
 *  - Oluşturan kullanıcı parametre olarak alınmaz; fonksiyon içinde `auth.uid()` kullanılır.
 *  - Fonksiyon `id` ile birlikte `updated_at` (koşullu güncellemenin sürümü) da döner. Dönmezse
 *    aşağıdaki ek `select` yedek yolu kullanılır.
 *  - Teknoloji etiketleri aynı çağrıda yazılır (atomik); bu yüzden `p_technologies` tahmin edildi.
 *  - `security invoker` / `definer` seçimi Tech Lead'indir (sahip satırı eklenirken RLS'e takılmamalı).
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PostgrestError } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { DraftVersion, ProductDraft } from "./types";

/** TAHMİNİ parametreler: `p_` önekli, ProductDraft alanlarıyla birebir. */
export type CreateDraftProductArgs = {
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

/**
 * Bilinen: ürün id'si (uuid) döner. Önerilen `updated_at` dönüşü tipe yazılmadı; çalışma anında
 * `{ id, updated_at }` (tek satır ya da tablo) dönerse de okunur.
 */
type CreateDraftProductReturns = string;

type DatabaseWithCreateDraftProduct = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: {
      create_draft_product: {
        Args: CreateDraftProductArgs;
        Returns: CreateDraftProductReturns;
      };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export function toCreateDraftProductArgs(draft: ProductDraft): CreateDraftProductArgs {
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

/** Dönüş biçimi kesin olmadığı için id ve (varsa) updated_at esnek okunur. */
function readCreated(data: unknown): { id: string; updated_at: string | null } | null {
  if (typeof data === "string" && data) return { id: data, updated_at: null };
  const row = Array.isArray(data) ? data[0] : data;
  if (row && typeof row === "object" && "id" in row && typeof row.id === "string") {
    const updatedAt =
      "updated_at" in row && typeof row.updated_at === "string" ? row.updated_at : null;
    return { id: row.id, updated_at: updatedAt };
  }
  return null;
}

export type CreateDraftProductResult =
  | { ok: true; data: DraftVersion }
  /** Ürün oluşturuldu ama sürümü okunamadı: id döner, sürüm boş kalır. */
  | { ok: false; kind: "version_unknown"; id: string; error: PostgrestError | null }
  | { ok: false; kind: "rpc"; error: PostgrestError | null };

export async function createDraftProduct(
  supabase: ServerClient,
  draft: ProductDraft,
): Promise<CreateDraftProductResult> {
  // TAHMİNİ: gerçek tipler gelince bu cast kalkar (dosya başındaki nota bakın).
  const db = (supabase as unknown as SupabaseClient<DatabaseWithCreateDraftProduct>).schema(
    "marketplace",
  );
  const { data, error } = await db.rpc("create_draft_product", toCreateDraftProductArgs(draft));
  if (error) return { ok: false, kind: "rpc", error };

  const created = readCreated(data);
  if (!created) return { ok: false, kind: "rpc", error: null };
  if (created.updated_at) return { ok: true, data: created as DraftVersion };

  // Yedek yol: fonksiyon updated_at döndürmüyorsa sürüm ayrıca okunur.
  const version = await supabase
    .schema("marketplace")
    .from("products")
    .select("updated_at")
    .eq("id", created.id)
    .maybeSingle();
  if (version.error || !version.data) {
    return { ok: false, kind: "version_unknown", id: created.id, error: version.error };
  }
  return { ok: true, data: { id: created.id, updated_at: version.data.updated_at } };
}
