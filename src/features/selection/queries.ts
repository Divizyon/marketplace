import "server-only";
import { connection } from "next/server";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { qr_svg } from "@/shared/qr/qr";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { effectiveRange, pageRange, SELECTION_STATUSES, type SelectionListQuery } from "./list";
import { SHORT_LINK_PATH, UUID_PATTERN } from "./paths";
import { build_deck, start_blocked_reason } from "./presentation";
import { get_short_link_for_product, get_short_link_for_selection } from "./short-link";
import { synthetic } from "./synthetic";
import {
  isSelectionStatus,
  SELECTION_HINT_MESSAGES,
  SELECTION_LOAD_FAILED,
  SELECTION_NO_ACCESS,
  type PresentationState,
  type Selection,
  type SelectionCandidate,
  type SelectionDetailData,
  type SelectionListItem,
  type SelectionProduct,
  type SelectionProductItem,
  type SelectionShareLink,
} from "./types";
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

/** QR'a kodlanan adres: `?via=qr` erişim sayacında QR kanalını ayırır (T-076). */
export function qr_link_url(url: string): string {
  return `${url}?via=qr`;
}

/**
 * Detay ekranındaki paylaşım paneli (T-068 · AC-4.1.5-02). Yalnızca Program Ekibi. Kısa kod
 * `public_selections`'tan okunduğu için seçki Yayında değilse `null` döner (AC-4.1.5-03); uygulama
 * kod üretmez. Bağlantı sahnedekiyle aynı kalıpla hazırlanır (`stage_link`).
 */
export async function get_selection_share_link(
  selection_id: string,
): Promise<SelectionShareLink | null> {
  await requireProgramTeam();
  const link = await get_short_link_for_selection(selection_id);
  const shown = stage_link(link);
  return link && shown ? { code: link.code, ...shown } : null;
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

/*
 * Seçki yönetimi okumaları (T-065, T-066, T-067). Kullanıcının oturumuyla, RLS altında çalışır; her
 * okuma önce Program Ekibi yetkisini lib/auth ile doğrular. Sözleşme: divizyon-veri ·
 * docs/marketplace/secki.md · Okuma. Kapaklar yetki kontrolünden sonra sunucuda imzalanır.
 */

/** Ürün ekleme listesinde bir seferde gösterilen ürün sayısı (`list_selection_candidates` varsayılanı). */
export const SELECTION_CANDIDATE_LIMIT = 20;

/** Aynı başlık uyarısı için okunan en fazla seçki (`list_selections` `limit` üst sınırı). */
const SAME_TITLE_SCAN_LIMIT = 100;

type ReadError = { code?: string; hint?: string | null; message?: string };

function read_failure(scope: string, error: ReadError): Result<never> {
  if (error.code === "42501") return fail(SELECTION_NO_ACCESS);
  if (error.code === "22023" && error.hint && Object.hasOwn(SELECTION_HINT_MESSAGES, error.hint)) {
    return fail(SELECTION_HINT_MESSAGES[error.hint as keyof typeof SELECTION_HINT_MESSAGES]);
  }
  console.error(`[selection] ${scope}:`, error.code, error.message);
  return fail(SELECTION_LOAD_FAILED);
}

function to_maturity(value: string | null): Maturity | null {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value) ? (value as Maturity) : null;
}

/** Kapak yollarını tek çağrıda imzalar; kapağı olmayan ya da imzalanamayan `null`. */
async function sign_cover_paths(
  supabase: Awaited<ReturnType<typeof createClient>>,
  paths: readonly (string | null)[],
): Promise<(string | null)[]> {
  const keys = paths.filter((p): p is string => Boolean(p));
  const urls = keys.length > 0 ? await signStorageKeys(supabase, keys) : new Map();
  return paths.map((p) => (p ? (urls.get(p) ?? null) : null));
}

/**
 * Seçki detayı (T-066 · AC-4.1.3-01). Seçki yoksa `null` (sayfa 404 verir); arşivdeki de döner.
 * `updated_at` olduğu gibi tutulur; kayıtlarda `p_updated_at` olarak aynen geri gider (AC-4.1.3-05).
 */
export async function get_selection_detail(
  selection_id: string,
): Promise<Result<SelectionDetailData | null>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .rpc("get_selection", { p_id: selection_id });
  if (error) return read_failure("get_selection", error);

  const row = data?.[0];
  if (!row) return ok(null);
  if (!isSelectionStatus(row.status)) {
    console.error("[selection] get_selection: bilinmeyen durum", row.status);
    return fail(SELECTION_LOAD_FAILED);
  }
  return ok({
    id: row.id,
    title: row.title,
    description: row.description || null,
    event_date: row.event_date,
    status: row.status,
    updated_at: row.updated_at,
    updated_by_name: row.updated_by_name || null,
  });
}

/**
 * Seçkideki ürünler, sunum sırasıyla (T-066 · AC-4.1.3-01, -06). Silinmiş ya da vitrinden kalkmış
 * ürün de döner ve `unpublished` işaretlenir. Not yalnızca Program Ekibine döner (AC-4.1.2-05).
 */
export async function list_selection_items(
  selection_id: string,
): Promise<Result<SelectionProductItem[]>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .rpc("list_selection_products", { p_id: selection_id });
  if (error) return read_failure("list_selection_products", error);

  const rows = [...(data ?? [])].sort((a, b) => a.position - b.position);
  const covers = await sign_cover_paths(
    supabase,
    rows.map((row) => row.cover_path),
  );
  return ok(
    rows.map((row, i) => ({
      product: {
        id: row.product_id,
        name: row.name,
        team_name: row.team_name || null,
        maturity: to_maturity(row.maturity),
        cover_url: covers[i],
      },
      position: row.position,
      note: row.note || null,
      unpublished: !row.is_public,
    })),
  );
}

/**
 * Seçkiye eklenebilir ürünler (T-065 · AC-4.1.2-01, -02): yalnız Yayında ve silinmemiş ürünler,
 * ad içinde sunucuda PostgreSQL araması (Türkçe İ/i, I/ı eşleşmesi veritabanında).
 */
export async function list_candidates(q: string): Promise<Result<SelectionCandidate[]>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_selection_candidates", {
    p_q: q || undefined,
    p_limit: SELECTION_CANDIDATE_LIMIT,
    p_offset: 0,
  });
  if (error) return read_failure("list_selection_candidates", error);

  const rows = data ?? [];
  const covers = await sign_cover_paths(
    supabase,
    rows.map((row) => row.cover_path),
  );
  return ok(
    rows.map((row, i) => ({
      id: row.id,
      name: row.name,
      team_name: row.team_name || null,
      maturity: to_maturity(row.maturity),
      cover_url: covers[i],
    })),
  );
}

/**
 * Seçki listesinin bir sayfası (T-067 · AC-4.1.4-01, -02). Bir fazla satır istenir; çağıran
 * `splitPage` ile böler. Durum seçilmediyse Arşiv hariç hepsi döner (veritabanı kuralı).
 */
export async function list_selection_page(
  query: SelectionListQuery,
): Promise<Result<SelectionListItem[]>> {
  await requireProgramTeam();
  const { from, to } = effectiveRange(query);
  const { offset, limit } = pageRange(query.page);
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_selections", {
    p_statuses: query.statuses.length > 0 ? query.statuses : undefined,
    p_from: from ?? undefined,
    p_to: to ?? undefined,
    p_q: query.q || undefined,
    p_offset: offset,
    p_limit: limit,
  });
  if (error) return read_failure("list_selections", error);

  const items: SelectionListItem[] = [];
  for (const row of data ?? []) {
    if (!isSelectionStatus(row.status)) {
      console.error("[selection] list_selections: bilinmeyen durum", row.status);
      continue;
    }
    items.push({ ...row, status: row.status });
  }
  return ok(items);
}

/**
 * Başlıkta kısmi eşleşen seçkilerin başlıkları, Arşiv dahil (AC-4.1.1-03 · aynı başlık uyarısı).
 * Tam eşleşme uygulamada `hasSameTitle` ile aranır; en fazla 100 seçki okunur.
 */
export async function find_selection_titles(title: string): Promise<Result<string[]>> {
  await requireProgramTeam();
  const q = title.trim();
  if (!q) return ok([]);
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_selections", {
    p_statuses: [...SELECTION_STATUSES],
    p_q: q,
    p_limit: SAME_TITLE_SCAN_LIMIT,
    p_offset: 0,
  });
  if (error) return read_failure("list_selections", error);
  return ok((data ?? []).map((row) => row.title));
}
