/**
 * İmzalar `lib/database.types.ts`'ten gelir (#35, `npm run db:types`). İki fonksiyon da
 * `security definer`; kullanıcıyı içeride `auth.uid()` ile alır, kullanıcı parametresi yoktur.
 *
 * create_draft_product: ürünü, etiketleri, oluşturanın Ürün Sahibi satırını ve 'created' işlem
 *   kaydını birlikte yazar, `{ id, updated_at }` döner. Aynı `p_id` ile tekrar çağrılırsa (yanıt
 *   kaybolup tekrar basıldıysa) aynı ürünü döner.
 *
 * update_draft_product: alanları ve etiketleri tek çağrıda yazar, yeni `updated_at`'i döner. Koşul
 *   (durum draft ya da unpublished · AC-2.5.2-01, silinmemiş, sürüm eşit, ürün ekibi üyeliği)
 *   tutmazsa `null` döner. 5'ten fazla etikette 23514 (check_violation) döner.
 *
 * Nullable farkı: Postgres fonksiyon argümanları null bilgisi taşımaz, gen types onları non-null
 * yazar (ör. `p_name: string`); taslakta boş alan `null` gider. Bu yüzden alan argümanları burada
 * `| null` yapılır ve fark tek bir cast ile rpc çağrısında kapatılır.
 *
 * p_technologies SQL'de default'lu ama tipte zorunlu; unutulursa etiketlerin sıfırlanmasını önlemek için.
 * p_maturity ve p_support_email varsayılansız; update alanları ezdiği için gönderilmezse kayıtlı değer silinirdi.
 *
 * p_sprint_id (T-001 · divizyon-veri #189, 072000): `bigint default null`, imzanın sonunda. DEFAULT
 * NULL yüzünden gönderilmezse kayıtlı sprint silinir; bu yüzden tipte zorunlu ve her çağrıda gider.
 * Kaynak 'sprint_case' değilse DB null yazar; değer varsa başlamış sprint olmalı, değilse 23514.
 * Yerel tip: üretilen tipte henüz yok (Supabase CLI bu repoda çalıştırılmaz).
 * TODO(T-001): `npm run db:types` yenilenince `SprintArg` kaldırılacak.
 */
import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { DraftVersion, ProductDraft } from "./types";

type MarketplaceFunctions = Database["marketplace"]["Functions"];
type DraftProductFunction = "create_draft_product" | "update_draft_product";

/** Alan argümanlarını `| null` yapar; `p_id`, `p_updated_at`, `p_technologies` üretilen haliyle kalır. */
type WithNullableFields<T> = {
  [K in keyof T]: K extends "p_id" | "p_updated_at" | "p_technologies" ? T[K] : T[K] | null;
};

/** Yerel tip: `p_sprint_id` ve `p_platforms` (bkz. dosya notu; db:types yenilenince kaldırılacak). */
type LocalDraftArgs = { p_sprint_id: number | null; p_platforms: string[] };

type DraftProductArgs<F extends DraftProductFunction> = WithNullableFields<
  Omit<MarketplaceFunctions[F]["Args"], "p_sprint_id" | "p_platforms">
> &
  LocalDraftArgs;

export type CreateDraftProductArgs = DraftProductArgs<"create_draft_product">;

export type UpdateDraftProductArgs = DraftProductArgs<"update_draft_product">;

/**
 * Ürün alanları: `p_` önekli, ProductDraft alanlarıyla birebir. `p_technologies`, `p_maturity`,
 * `p_support_email` ve `p_sprint_id` zorunlu (bkz. dosya notu).
 */
type DraftProductFieldArgs = Omit<CreateDraftProductArgs, "p_id"> & {
  p_technologies: string[];
  p_maturity: string | null;
  p_support_email: string | null;
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function callDraftProductRpc<F extends DraftProductFunction>(
  supabase: ServerClient,
  fn: F,
  args: DraftProductArgs<F>,
) {
  // Postgres argümanları null bilgisi taşımaz, gen types non-null yazar; taslak alanları null olabilir.
  // p_sprint_id üretilen tipte henüz yok (yerel tip); cast bu farkı da kapatır.
  return supabase.schema("marketplace").rpc(fn, args as unknown as MarketplaceFunctions[F]["Args"]);
}

function toFieldArgs(draft: ProductDraft): DraftProductFieldArgs {
  return {
    p_name: draft.name,
    p_summary: draft.summary,
    p_description: draft.description,
    p_category: draft.category,
    // Geçiş süresince eski p_platform kolonu ilk seçili platformla uyumlu gönderilir; asıl kaynak p_platforms.
    p_platform: draft.platforms[0] ?? null,
    p_platforms: draft.platforms,
    p_source: draft.source,
    p_slug: draft.slug,
    p_partner_id: draft.partner_id,
    p_technologies: draft.technologies,
    p_maturity: draft.maturity,
    p_support_email: draft.support_email,
    p_sprint_id: draft.sprint_id,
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
  const { data, error } = await callDraftProductRpc(supabase, "create_draft_product", {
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
  const { data, error } = await callDraftProductRpc(supabase, "update_draft_product", {
    ...toFieldArgs(draft),
    p_id: current.id,
    p_updated_at: current.updated_at,
  });
  if (error) return { ok: false, kind: "rpc", error };
  // Üretilen tip `string` der; koşul tutmazsa fonksiyon `null` döner.
  const updatedAt: string | null = data;
  if (!updatedAt) return { ok: false, kind: "conflict" };
  return { ok: true, data: { id: current.id, updated_at: updatedAt } };
}
