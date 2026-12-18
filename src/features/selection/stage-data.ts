import "server-only";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { fail, ok, type Result } from "@/shared/result";
import type { PresentationPhase, PresentationState } from "./types";

/**
 * Sahne ve sunucu görünümünün, Elif'in seçki okumalarında (queries.ts) olmayan okumaları (Program
 * Ekibi; divizyon-veri #220, #221): sunum kaydı, ürün kısa kodu ve özeti. Kullanıcının oturumuyla (RLS).
 */

export type Db = Awaited<ReturnType<typeof createClient>>;

export const READ_ERROR = "Seçki bilgileri şu anda okunamıyor. Lütfen biraz sonra tekrar deneyin.";

/**
 * Üretilen tipler (supabase gen types) SQL'de null alabilen argümanları `string` gösteriyor:
 * `p_updated_at` (sunum kaydı yokken), `p_product_id` (ürünsüz aşama ve seçki ziyareti). SQL
 * fonksiyonları null'ı kabul eder (selection_presentation.sql, selection_access.sql); tip yalnızca
 * burada daraltılır.
 */
export const nullable_arg = (value: string | null) => value as string;

const PHASES: readonly PresentationPhase[] = ["not_started", "opening", "live", "closing", "ended"];

const to_phase = (value: string): PresentationPhase =>
  PHASES.includes(value as PresentationPhase) ? (value as PresentationPhase) : "not_started";

/** Bağlantının açıldığı site adresi. QA'nın preview'da okuttuğu QR preview'a gider. */
export async function site_origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "marketplace.divizyon.dev";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Kapak yollarını tek çağrıda imzalar; kapağı olmayan ya da imzalanamayan ürün `null`. */
export async function sign_covers(
  db: Db,
  products: readonly { product_id: string; cover_path: string | null }[],
): Promise<Map<string, string | null>> {
  const paths = products.flatMap((p) => (p.cover_path ? [p.cover_path] : []));
  const urls = paths.length > 0 ? await signStorageKeys(db, paths) : new Map<string, string>();
  return new Map(
    products.map((p) => [p.product_id, p.cover_path ? (urls.get(p.cover_path) ?? null) : null]),
  );
}

/** Sunum kaydı. Kayıt yoksa sunum başlamamıştır: `version` ve `started_at` null. */
export type PresentationSnapshot = {
  state: PresentationState;
  /** Kaydın `updated_at`'i: koşullu yazımların sürümü (seçkininki değil). */
  version: string | null;
  /** Sunucu görünümündeki geçen süre için. */
  started_at: string | null;
};

const NOT_STARTED_AT = new Date(0).toISOString();

/** `selection_presentations` (RLS: Program Ekibi). Okuma RPC'si yok. */
export async function read_stage_presentation(
  db: Db,
  selection_id: string,
): Promise<Result<PresentationSnapshot>> {
  const { data, error } = await db
    .schema("marketplace")
    .from("selection_presentations")
    .select(
      "phase, current_product_id, presented_product_ids, is_rehearsal, started_at, updated_at",
    )
    .eq("selection_id", selection_id)
    .maybeSingle();
  if (error) return fail(READ_ERROR);
  if (!data) {
    return ok({
      state: {
        selection_id,
        phase: "not_started",
        current_product_id: null,
        presented_product_ids: [],
        is_rehearsal: false,
        updated_at: NOT_STARTED_AT,
      },
      version: null,
      started_at: null,
    });
  }
  return ok({
    state: {
      selection_id,
      phase: to_phase(data.phase),
      current_product_id: data.current_product_id,
      presented_product_ids: data.presented_product_ids,
      is_rehearsal: data.is_rehearsal,
      updated_at: data.updated_at,
    },
    version: data.updated_at,
    started_at: data.started_at,
  });
}

/**
 * Elif'in okumalarının (`get_selection_detail`, `list_selection_items`) taşımadığı ürün alanları:
 * kısa kod (`selection_products`, Program Ekibi RLS) ve vitrin özeti (`public_products`; yalnızca
 * vitrindeki ürünlerde vardır).
 */
export type StageExtras = {
  short_codes: Map<string, string>;
  summaries: Map<string, string | null>;
};

export async function read_stage_extras(
  db: Db,
  selection_id: string,
  product_ids: readonly string[],
): Promise<Result<StageExtras>> {
  if (product_ids.length === 0) return ok({ short_codes: new Map(), summaries: new Map() });
  const m = db.schema("marketplace");
  const [codes, summaries] = await Promise.all([
    m.from("selection_products").select("product_id, short_code").eq("selection_id", selection_id),
    m
      .from("public_products")
      .select("id, summary")
      .in("id", [...product_ids]),
  ]);
  if (codes.error || summaries.error) return fail(READ_ERROR);
  return ok({
    short_codes: new Map((codes.data ?? []).map((c) => [c.product_id, c.short_code])),
    summaries: new Map(
      (summaries.data ?? []).flatMap((p) => (p.id ? [[p.id, p.summary] as const] : [])),
    ),
  });
}
