"use server";

import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "./paths";
import {
  nullable_arg,
  read_stage_presentation,
  type Db,
  type PresentationSnapshot,
} from "./stage-data";

/**
 * Sunum yazımları (US-4.2.1, US-4.2.2, T-075; divizyon-veri #221). Yalnızca Program Ekibi. Sahne tek
 * yazardır; her yazım sunum kaydının sürümüne (`p_updated_at`) koşulludur ve yeni sürüm istemciye
 * döner. RPC null dönerse (sürüm değişmiş ya da durum uygun değil) güncel kayıt okunup döner:
 * istemci ona göre yeniden dener ya da durur. Mükerrer çağrı güvenlidir (RPC mevcut sürümü döner).
 *
 * Hata sözleşmesi: 42501 yetki, 22023 geçersiz girdi, 23514 ürün kuralı → `rejected`;
 * 23514 `product_not_public` → `product_not_public` (sahne ürünü atlar). Diğer hatalar fırlatılır:
 * istemci ağ hatası gibi yeniden dener.
 */

export type WritePhase = "opening" | "live" | "closing";

const WRITE_PHASES: readonly WritePhase[] = ["opening", "live", "closing"];

export type PresentationWrite =
  | { ok: true; version: string }
  | { ok: false; reason: "stale"; current: PresentationSnapshot | null }
  | { ok: false; reason: "product_not_public"; product_id: string }
  | { ok: false; reason: "rejected" };

export type PresentationStart =
  | { ok: true; snapshot: PresentationSnapshot }
  | { ok: false; reason: "stale"; current: PresentationSnapshot | null }
  | { ok: false; reason: "rejected" };

type RpcError = { code?: string; hint?: string; message: string };

const is_version = (value: unknown): value is string | null =>
  value === null || (typeof value === "string" && value.length > 0 && value.length <= 64);

const REJECTED_CODES = new Set(["42501", "22023", "23514"]);

/** Beklenen hata `rejected`; beklenmeyen hata fırlatılır (istemci yeniden dener). */
function rejected(error: RpcError): { ok: false; reason: "rejected" } {
  if (!REJECTED_CODES.has(error.code ?? "")) throw new Error(`Sunum yazılamadı: ${error.message}`);
  console.error("[selection] sunum yazımı reddedildi", error.code, error.hint);
  return { ok: false, reason: "rejected" };
}

async function stale(db: Db, selection_id: string) {
  const current = await read_stage_presentation(db, selection_id);
  return {
    ok: false as const,
    reason: "stale" as const,
    current: current.ok ? current.data : null,
  };
}

/**
 * Sunumu başlatır ya da süren koşuyu sürdürür (Taslak seçkide prova). Kayıt yoksa `version` null.
 * Başarıda güncel kayıt döner: `started_at` değiştiyse yeni koşu açılmıştır.
 */
export async function save_presentation_start(
  selection_id: unknown,
  version: unknown,
): Promise<PresentationStart> {
  await requireProgramTeam();
  if (
    typeof selection_id !== "string" ||
    !UUID_PATTERN.test(selection_id) ||
    !is_version(version)
  ) {
    return { ok: false, reason: "rejected" };
  }
  const db = await createClient();
  const { data, error } = await db.schema("marketplace").rpc("start_selection_presentation", {
    p_selection_id: selection_id,
    p_updated_at: nullable_arg(version),
  });
  if (error) return rejected(error);
  if (!data) return stale(db, selection_id);
  const snapshot = await read_stage_presentation(db, selection_id);
  if (!snapshot.ok) throw new Error(snapshot.error);
  return { ok: true, snapshot: snapshot.data };
}

/** Aşama ve sahnedeki ürün. `live`'da ürün zorunlu, diğer aşamalarda ürün yok. */
export async function save_presentation_state(
  selection_id: unknown,
  version: unknown,
  phase: unknown,
  product_id: unknown,
): Promise<PresentationWrite> {
  await requireProgramTeam();
  const valid =
    typeof selection_id === "string" &&
    UUID_PATTERN.test(selection_id) &&
    is_version(version) &&
    WRITE_PHASES.includes(phase as WritePhase) &&
    (phase === "live"
      ? typeof product_id === "string" && UUID_PATTERN.test(product_id)
      : product_id === null);
  if (!valid) return { ok: false, reason: "rejected" };

  const db = await createClient();
  const { data, error } = await db.schema("marketplace").rpc("set_selection_presentation_state", {
    p_selection_id: selection_id,
    p_updated_at: nullable_arg(version),
    p_phase: phase as WritePhase,
    p_product_id: nullable_arg(product_id as string | null),
  });
  if (error) {
    if (error.code === "23514" && error.hint === "product_not_public" && product_id) {
      return { ok: false, reason: "product_not_public", product_id: product_id as string };
    }
    return rejected(error);
  }
  return data ? { ok: true, version: data } : stale(db, selection_id);
}

export async function save_presentation_end(
  selection_id: unknown,
  version: unknown,
): Promise<PresentationWrite> {
  await requireProgramTeam();
  if (
    typeof selection_id !== "string" ||
    !UUID_PATTERN.test(selection_id) ||
    !is_version(version)
  ) {
    return { ok: false, reason: "rejected" };
  }
  const db = await createClient();
  const { data, error } = await db.schema("marketplace").rpc("end_selection_presentation", {
    p_selection_id: selection_id,
    p_updated_at: nullable_arg(version),
  });
  if (error) return rejected(error);
  return data ? { ok: true, version: data } : stale(db, selection_id);
}

/**
 * Sunum sırasında yayın durumu kontrolü (T-075 AC-03/04/05): seçkideki ürün → vitrinde mi.
 * Yalnızca bu harita döner; not ve diğer alanlar dönmez. Okunamazsa `null` (sahne bir sonraki
 * kontrolü bekler).
 */
export async function get_public_status(
  selection_id: unknown,
): Promise<Record<string, boolean> | null> {
  await requireProgramTeam();
  if (typeof selection_id !== "string" || !UUID_PATTERN.test(selection_id)) return null;
  const db = await createClient();
  const { data, error } = await db
    .schema("marketplace")
    .rpc("list_selection_products", { p_id: selection_id });
  if (error) return null;
  return Object.fromEntries((data ?? []).map((p) => [p.product_id, p.is_public]));
}
