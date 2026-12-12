import "server-only";
import { headers } from "next/headers";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { fail, ok, type Result } from "@/shared/result";
import { UUID_PATTERN } from "./paths";
import { build_deck } from "./presentation";
import type { PresentationPhase, PresentationState, Selection, SelectionStatus } from "./types";

/**
 * Sahne ve sunucu görünümünün okumaları (Program Ekibi; divizyon-veri #220, #221). Kullanıcının
 * oturumuyla (RLS). Elif'in #133'ü queries.ts'e aynı RPC'lerin okumalarını ekliyor; çakışmamak için
 * burada ayrı adlarla durur, #133 merge olunca birleştirilecek.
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

const STATUSES: readonly SelectionStatus[] = ["draft", "published", "closed", "archived"];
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

/** `list_selection_products` satırı (+ ürün kısa kodu ve vitrin özeti). Not yalnızca sunucu görünümüne gider. */
export type StageSourceProduct = {
  product_id: string;
  position: number;
  name: string;
  maturity: string | null;
  team_name: string | null;
  cover_path: string | null;
  note: string | null;
  is_public: boolean;
  short_code: string | null;
  summary: string | null;
};

/** `get_selection` → uygulama tipi. Bilinmeyen durum "closed" sayılır: sunum açılmaz. */
export async function read_stage_selection(
  db: Db,
  selection_id: string,
): Promise<Result<Selection | null>> {
  const { data, error } = await db
    .schema("marketplace")
    .rpc("get_selection", { p_id: selection_id })
    .maybeSingle();
  if (error) return fail(READ_ERROR);
  if (!data) return ok(null);
  return ok({
    id: data.id,
    title: data.title,
    description: data.description,
    event_date: data.event_date,
    status: STATUSES.includes(data.status as SelectionStatus)
      ? (data.status as SelectionStatus)
      : "closed",
    short_code: data.short_code,
    updated_at: data.updated_at,
  });
}

/**
 * Seçkideki ürünler, sunum sırasıyla: `list_selection_products` + ürün kısa kodu
 * (`selection_products`) + özet (`public_products`; yalnızca vitrindeki ürünlerde vardır).
 */
export async function read_stage_products(
  db: Db,
  selection_id: string,
): Promise<Result<StageSourceProduct[]>> {
  const m = db.schema("marketplace");
  const [items, codes] = await Promise.all([
    m.rpc("list_selection_products", { p_id: selection_id }),
    m.from("selection_products").select("product_id, short_code").eq("selection_id", selection_id),
  ]);
  if (items.error || codes.error) return fail(READ_ERROR);

  const rows = items.data ?? [];
  const ids = rows.map((p) => p.product_id);
  const summaries =
    ids.length > 0
      ? await m.from("public_products").select("id, summary").in("id", ids)
      : { data: [], error: null };
  if (summaries.error) return fail(READ_ERROR);

  const summary_by_id = new Map((summaries.data ?? []).map((p) => [p.id, p.summary]));
  const code_by_id = new Map((codes.data ?? []).map((c) => [c.product_id, c.short_code]));
  return ok(
    rows
      .map((p) => ({
        product_id: p.product_id,
        position: p.position,
        name: p.name,
        maturity: p.maturity,
        team_name: p.team_name,
        cover_path: p.cover_path,
        note: p.note,
        is_public: p.is_public,
        short_code: code_by_id.get(p.product_id) ?? null,
        summary: summary_by_id.get(p.product_id) ?? null,
      }))
      .sort((a, b) => a.position - b.position),
  );
}

export type StageSource = {
  selection: Selection;
  products: StageSourceProduct[];
  presentation: PresentationSnapshot;
};

export async function read_stage_source(
  db: Db,
  selection_id: string,
): Promise<Result<StageSource | null>> {
  const [selection, products, presentation] = await Promise.all([
    read_stage_selection(db, selection_id),
    read_stage_products(db, selection_id),
    read_stage_presentation(db, selection_id),
  ]);
  if (!selection.ok) return selection;
  if (!products.ok) return products;
  if (!presentation.ok) return presentation;
  if (!selection.data) return ok(null);
  return ok({
    selection: selection.data,
    products: products.data,
    presentation: presentation.data,
  });
}

/** Sunucu görünümünün ürünü: adı ve etkinlik notu (yalnızca burada; sahneye gitmez). */
export type PresenterProduct = { product_id: string; name: string; note: string | null };

export type PresenterData = {
  selection: Pick<Selection, "id" | "title">;
  /** Sahnedeki sırayla aynı: vitrindeki ürünler, sunum sırasıyla. */
  deck: PresenterProduct[];
  /** Yayında olmadığı için sunuma alınmayan ürünlerin adları (AC-4.2.5-04). */
  excluded: string[];
  presentation: PresentationSnapshot;
};

/** Sunucu görünümü verisi (T-074). Yalnızca Program Ekibi. Notlar `list_selection_products`'tan. */
export async function get_presenter_data(
  selection_id: string,
): Promise<Result<PresenterData | null>> {
  await requireProgramTeam();
  if (!UUID_PATTERN.test(selection_id)) return ok(null);
  const source = await read_stage_source(await createClient(), selection_id);
  if (!source.ok) return source;
  if (!source.data) return ok(null);
  const { selection, products, presentation } = source.data;
  return ok({
    selection: { id: selection.id, title: selection.title },
    deck: build_deck(products).map(({ product_id, name, note }) => ({ product_id, name, note })),
    excluded: products.filter((p) => !p.is_public).map((p) => p.name),
    presentation,
  });
}
