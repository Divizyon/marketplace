import "server-only";
import { connection } from "next/server";
import { requireProgramTeam } from "@/lib/auth/permissions";
import type { Json } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { MATURITY_LABELS } from "@/shared/product-status";
import { qr_svg } from "@/shared/qr/qr";
import { fail, ok, type Result } from "@/shared/result";
import { SELECTION_GO_PATH, SHORT_LINK_PATH, UUID_PATTERN } from "./paths";
import { build_deck, start_blocked_reason } from "./presentation";
import {
  READ_ERROR,
  read_stage_source,
  sign_covers,
  site_origin,
  type PresentationSnapshot,
} from "./stage-data";
import type { Selection } from "./types";

/**
 * Seçki okumaları (divizyon-veri #220, #221), kullanıcının oturumuyla (RLS). Sahnenin Program Ekibi
 * okumaları stage-data.ts'te; izleyici okumaları oturumsuz (anon RPC). Kapaklar `cover_path` →
 * kısa ömürlü imzalı URL (vitrin kartıyla aynı yardımcı).
 */

export type StageLink = { url: string; display: string; qr_svg: string };

/** Sahnedeki ürün. Etkinlik notu bilerek yoktur: sahneye hiçbir koşulda gitmez (AC-4.2.4-02). */
export type StageProduct = {
  product_id: string;
  name: string;
  summary: string | null;
  team_name: string | null;
  /** Olgunluk rozeti metni (Demo, Beta, Yayında, Durduruldu). */
  maturity: string | null;
  cover_url: string | null;
  link: StageLink | null;
};

export type StageData = {
  selection: Selection;
  /** Vitrindeki ürünler, sunum sırasıyla. */
  deck: StageProduct[];
  /** Sunum açılamıyorsa nedeni (AC-4.2.1-01). */
  blocked_reason: string | null;
  presentation: PresentationSnapshot;
  /** Kapanış ekranındaki seçki bağlantısı; yalnızca Yayında seçkide (AC-4.2.1-03). */
  selection_link: StageLink | null;
};

/** QR `?via=qr` taşır (kanal sayımı); ekranda yazan bağlantı işaretsizdir (elle yazılır). */
function stage_link(origin: string, code: string | null): StageLink | null {
  if (!code) return null;
  const url = `${origin}${SHORT_LINK_PATH(code)}`;
  return { url, display: url.replace(/^https?:\/\//, ""), qr_svg: qr_svg(`${url}?via=qr`) };
}

const maturity_label = (value: string | null) =>
  value ? ((MATURITY_LABELS as Record<string, string>)[value] ?? null) : null;

/**
 * Sahne ekranı verisi (US-4.2.1, US-4.3.1-01). Yalnızca Program Ekibi. Ürünlerin kapakları ve QR
 * SVG'leri burada bir kez hazırlanır: sahnede geçiş ağ beklemez (AC-4.2.2-04).
 */
export async function get_stage_data(selection_id: string): Promise<Result<StageData | null>> {
  await requireProgramTeam();
  if (!UUID_PATTERN.test(selection_id)) return ok(null);
  const db = await createClient();
  const source = await read_stage_source(db, selection_id);
  if (!source.ok) return source;
  if (!source.data) return ok(null);

  const { selection, products, presentation } = source.data;
  const deck = build_deck(products);
  const [covers, origin] = await Promise.all([sign_covers(db, deck), site_origin()]);
  return ok({
    selection,
    deck: deck.map((p) => ({
      product_id: p.product_id,
      name: p.name,
      summary: p.summary,
      team_name: p.team_name,
      maturity: maturity_label(p.maturity),
      cover_url: covers.get(p.product_id) ?? null,
      link: stage_link(origin, p.short_code),
    })),
    blocked_reason: start_blocked_reason(selection, products),
    presentation,
    selection_link:
      selection.status === "published" ? stage_link(origin, selection.short_code) : null,
  });
}

export type ViewerPhase = "not_started" | "live" | "ended";

/** `get_selection_viewer` ürün öğesi: ziyaretçiye açık alanlar; not ve kısa kod dönmez. */
export type SelectionViewerProduct = {
  product_id: string;
  name: string;
  team_name: string | null;
  cover_path: string | null;
  slug: string;
};

/** `get_selection_viewer` sözleşmesi (divizyon-veri #221). */
export type SelectionViewer = {
  selection_id: string;
  title: string;
  event_date: string;
  phase: ViewerPhase;
  current_product: SelectionViewerProduct | null;
  /** Listelenecek ürünler: sunum sürerken sunulanlar, bitince hepsi. */
  products: SelectionViewerProduct[];
  remaining_count: number;
  /** Seçki ya da sunum durumu değişince değişir (ETag, tırnaklı). */
  version: string;
};

/**
 * `not_found`: biçimsiz kimlik. `unavailable`: satır yok; seçki yok ya da Yayında değil, ikisi aynı
 * ekranı gösterir (uuid varlığı dışarı açılmaz; Tech Lead kararı, 12 Ara).
 */
export type ViewerLookup =
  { kind: "not_found" } | { kind: "unavailable" } | { kind: "found"; viewer: SelectionViewer };

function viewer_product(value: Json | undefined): SelectionViewerProduct | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { product_id, name, team_name, cover_path, slug } = value;
  if (typeof product_id !== "string" || typeof name !== "string" || typeof slug !== "string") {
    return null;
  }
  return {
    product_id,
    name,
    slug,
    team_name: typeof team_name === "string" ? team_name : null,
    cover_path: typeof cover_path === "string" ? cover_path : null,
  };
}

/** Sunumun açılışı ve kapanışı izleyici için "sunum sürüyor"dur. */
const to_viewer_phase = (phase: string): ViewerPhase =>
  phase === "ended" ? "ended" : phase === "not_started" ? "not_started" : "live";

/**
 * İzleyici okuması (US-4.3.2). Oturumsuz. Ürünler vitrin kuralıyla süzülür, provada `not_started`
 * ve boş liste döner (SQL'de). Not dönmez.
 */
export async function get_selection_viewer(selection_id: string): Promise<Result<ViewerLookup>> {
  await connection();
  if (!UUID_PATTERN.test(selection_id)) return ok({ kind: "not_found" });
  const db = await createClient();
  const { data, error } = await db
    .schema("marketplace")
    .rpc("get_selection_viewer", { p_selection_id: selection_id })
    .maybeSingle();
  if (error) return fail(READ_ERROR);
  if (!data) return ok({ kind: "unavailable" });
  return ok({
    kind: "found",
    viewer: {
      selection_id: data.selection_id,
      title: data.title,
      event_date: data.event_date,
      phase: to_viewer_phase(data.phase),
      current_product: viewer_product(data.current_product),
      products: (Array.isArray(data.products) ? data.products : []).flatMap(
        (p) => viewer_product(p) ?? [],
      ),
      remaining_count: data.remaining_count,
      version: `"${data.version}"`,
    },
  });
}

export type ViewerProduct = {
  product_id: string;
  name: string;
  team_name: string | null;
  cover_url: string | null;
  /** `/selections/<id>/go/<ürün>`: "Ürün sayfasına git" sayımı bu route'ta yapılır. */
  href: string;
};

/** İstemciye giden görünüm: kapaklar imzalı. */
export type ViewerView = {
  phase: ViewerPhase;
  current_product: ViewerProduct | null;
  products: ViewerProduct[];
  remaining_count: number;
};

/** Görünümü istemciye hazırlar. Kapaklar yalnızca burada imzalanır (304'te çağrılmaz). */
export async function to_viewer_view(viewer: SelectionViewer): Promise<ViewerView> {
  const shown = [...(viewer.current_product ? [viewer.current_product] : []), ...viewer.products];
  const covers = await sign_covers(await createClient(), shown);
  const to_view = (p: SelectionViewerProduct): ViewerProduct => ({
    product_id: p.product_id,
    name: p.name,
    team_name: p.team_name,
    cover_url: covers.get(p.product_id) ?? null,
    href: SELECTION_GO_PATH(viewer.selection_id, p.product_id),
  });
  return {
    phase: viewer.phase,
    current_product: viewer.current_product ? to_view(viewer.current_product) : null,
    products: viewer.products.map(to_view),
    remaining_count: viewer.remaining_count,
  };
}

/** Ürün sayfasındaki "<başlık> seçkisine dön" bağlantısı için: yalnızca Yayında seçki. */
export async function get_return_selection(
  selection_id: string,
): Promise<{ id: string; title: string } | null> {
  await connection();
  if (!UUID_PATTERN.test(selection_id)) return null;
  const db = await createClient();
  const { data } = await db
    .schema("marketplace")
    .from("public_selections")
    .select("id, title")
    .eq("id", selection_id)
    .maybeSingle();
  return data?.id && data.title ? { id: data.id, title: data.title } : null;
}
