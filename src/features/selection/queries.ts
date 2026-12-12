import "server-only";
import { connection } from "next/server";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { qr_svg } from "@/shared/qr/qr";
import { ok, type Result } from "@/shared/result";
import { SHORT_LINK_PATH, UUID_PATTERN } from "./paths";
import { build_deck, start_blocked_reason } from "./presentation";
import { get_short_link_for_product, get_short_link_for_selection } from "./short-link";
import { synthetic } from "./synthetic";
import type { PresentationState, Selection, SelectionProduct } from "./types";
import { visible_products, type ViewerPhase } from "./visibility";

/**
 * Seçki okumaları. Veri şimdilik sentetik (synthetic.ts); imzalar Result döndürür ki gerçek
 * sorgulara geçişte çağıranlar değişmesin. Kapaklar gerçek kalıpla imzalanır: `cover_path`
 * (`list_selection_products`) → kısa ömürlü imzalı URL (vitrin kartıyla aynı yardımcı).
 */

/** Kapak yollarını tek çağrıda imzalar; kapağı olmayan ya da imzalanamayan ürün `null`. */
async function sign_covers(
  products: readonly Pick<SelectionProduct, "product_id" | "cover_path">[],
): Promise<Map<string, string | null>> {
  const paths = products.flatMap((p) => (p.cover_path ? [p.cover_path] : []));
  const urls = paths.length > 0 ? await signStorageKeys(await createClient(), paths) : new Map();
  return new Map(
    products.map((p) => [p.product_id, p.cover_path ? (urls.get(p.cover_path) ?? null) : null]),
  );
}

export type StageLink = { url: string; display: string; qr_svg: string };

export type StageProduct = SelectionProduct & { cover_url: string | null; link: StageLink | null };

export type StageData = {
  selection: Selection;
  deck: StageProduct[];
  /** Sunum açılamıyorsa nedeni (AC-4.2.1-01). */
  blocked_reason: string | null;
  state: PresentationState;
  /** Kapanış ekranındaki seçki bağlantısı; yalnızca Yayında seçkide (AC-4.2.1-03). */
  selection_link: StageLink | null;
};

/** QR `?via=qr` taşır (kanal sayımı); ekranda yazan bağlantı işaretsizdir (elle yazılır). */
function stage_link(link: { url: string } | null): StageLink | null {
  if (!link) return null;
  return {
    url: link.url,
    display: link.url.replace(/^https?:\/\//, ""),
    qr_svg: qr_svg(`${link.url}?via=qr`),
  };
}

/**
 * Sahne ekranı verisi (US-4.2.1, US-4.3.1-01). Yalnızca Program Ekibi. Ürünlerin kapakları ve QR
 * SVG'leri burada bir kez hazırlanır: sahnede geçiş ağ beklemez (AC-4.2.2-04).
 */
export async function get_stage_data(selection_id: string): Promise<Result<StageData | null>> {
  await requireProgramTeam();
  const selection = synthetic.selection_by_id(selection_id);
  if (!selection) return ok(null);

  const products = synthetic.products(selection.id);
  const deck = build_deck(products);
  const [covers, links, selection_link] = await Promise.all([
    sign_covers(deck),
    Promise.all(deck.map((p) => get_short_link_for_product(selection.id, p.product_id))),
    selection.status === "published" ? get_short_link_for_selection(selection.id) : null,
  ]);

  return ok({
    selection,
    deck: deck.map((p, i) => ({
      ...p,
      cover_url: covers.get(p.product_id) ?? null,
      link: stage_link(links[i]),
    })),
    blocked_reason: start_blocked_reason(selection, products),
    state: synthetic.presentation(selection.id),
    selection_link: stage_link(selection_link),
  });
}

/** `get_selection_viewer` ürünü: ziyaretçiye açık alanlar; not dönmez. */
export type SelectionViewerProduct = Pick<
  SelectionProduct,
  "product_id" | "name" | "team_name" | "cover_path" | "short_code"
>;

/** `get_selection_viewer` sözleşmesi (divizyon-veri sunum PR'ı ile aynı adlar). */
export type SelectionViewer =
  | {
      /** Seçki var ama Yayında değil: "Bu seçki şu anda erişime kapalı". Diğer alanlar boş. */
      availability: "closed";
      title: null;
      event_date: null;
      phase: null;
      current_product: null;
      products: null;
      remaining_count: null;
      version: null;
    }
  | {
      availability: "available";
      title: string;
      event_date: string;
      phase: ViewerPhase;
      current_product: SelectionViewerProduct | null;
      /** Listelenecek ürünler, sunum sırasıyla. */
      products: SelectionViewerProduct[];
      remaining_count: number;
      /** Seçki ya da sunum durumu değişince değişir (ETag). */
      version: string;
    };

const CLOSED: SelectionViewer = {
  availability: "closed",
  title: null,
  event_date: null,
  phase: null,
  current_product: null,
  products: null,
  remaining_count: null,
  version: null,
};

/**
 * İzleyici okuması (US-4.3.2). Oturumsuz. Seçki yoksa `null` ("Seçki bulunamadı"); Yayında
 * değilse `availability: "closed"` (AC-4.3.2-05). Ürünler vitrin kuralıyla süzülür; provada
 * `not_started` ve boş liste döner (visibility.ts). Not dönmez.
 */
export async function get_selection_viewer(
  selection_id: string,
): Promise<Result<SelectionViewer | null>> {
  await connection();
  const selection = UUID_PATTERN.test(selection_id)
    ? synthetic.selection_by_id(selection_id)
    : null;
  if (!selection) return ok(null);
  if (selection.status !== "published") return ok(CLOSED);

  const state = synthetic.presentation(selection.id);
  const deck = build_deck(synthetic.products(selection.id));
  const visibility = visible_products(deck, state);
  const to_viewer = ({
    product_id,
    name,
    team_name,
    cover_path,
    short_code,
  }: SelectionProduct) => ({
    product_id,
    name,
    team_name,
    cover_path,
    short_code,
  });
  const by_id = new Map(deck.map((p) => [p.product_id, to_viewer(p)]));

  return ok({
    availability: "available",
    title: selection.title,
    event_date: selection.event_date,
    phase: visibility.phase,
    current_product: visibility.current_id ? (by_id.get(visibility.current_id) ?? null) : null,
    products: visibility.listed_ids.flatMap((id) => by_id.get(id) ?? []),
    remaining_count: visibility.remaining,
    version: `"${selection.updated_at}|${state.updated_at}"`,
  });
}

export type ViewerProduct = {
  product_id: string;
  name: string;
  team_name: string | null;
  cover_url: string | null;
  /** `/s/<ürün kodu>?via=list`: sayım kısa bağlantı route'unda yapılır. */
  href: string;
};

/** İstemciye giden görünüm: kapaklar imzalı, bağlantılar kısa koddan. */
export type ViewerView = {
  phase: ViewerPhase;
  current_product: ViewerProduct | null;
  products: ViewerProduct[];
  remaining_count: number;
};

/** Görünümü istemciye hazırlar. Kapaklar yalnızca burada imzalanır (304'te çağrılmaz). */
export async function to_viewer_view(
  viewer: Extract<SelectionViewer, { availability: "available" }>,
): Promise<ViewerView> {
  const shown = [...(viewer.current_product ? [viewer.current_product] : []), ...viewer.products];
  const covers = await sign_covers(shown);
  const to_view = (p: SelectionViewerProduct): ViewerProduct => ({
    product_id: p.product_id,
    name: p.name,
    team_name: p.team_name,
    cover_url: covers.get(p.product_id) ?? null,
    href: `${SHORT_LINK_PATH(p.short_code)}?via=list`,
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
  const selection = synthetic.selection_by_id(selection_id);
  return selection?.status === "published" ? { id: selection.id, title: selection.title } : null;
}
