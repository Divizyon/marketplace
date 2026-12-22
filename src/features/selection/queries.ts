import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import type { Json } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { qr_svg } from "@/shared/qr/qr";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { effectiveRange, pageRange, SELECTION_STATUSES, type SelectionListQuery } from "./list";
import { SELECTION_GO_PATH, SHORT_LINK_PATH, UUID_PATTERN } from "./paths";
import { build_deck, start_blocked_reason } from "./presentation";
import { get_short_link_for_selection } from "./short-link";
import {
  READ_ERROR,
  read_stage_extras,
  read_stage_presentation,
  sign_covers,
  site_origin,
  type PresentationSnapshot,
} from "./stage-data";
import {
  isSelectionStatus,
  SELECTION_HINT_MESSAGES,
  SELECTION_LOAD_FAILED,
  SELECTION_CANDIDATE_LIMIT,
  SELECTION_NO_ACCESS,
  type SelectionCandidate,
  type SelectionDetailData,
  type SelectionListItem,
  type SelectionProductItem,
  type SelectionShareLink,
} from "./types";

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
  selection: SelectionDetailData;
  /** Vitrindeki ürünler, sunum sırasıyla. */
  deck: StageProduct[];
  /** Sunum açılamıyorsa nedeni (AC-4.2.1-01). */
  blocked_reason: string | null;
  presentation: PresentationSnapshot;
  /** Kapanış ekranındaki seçki bağlantısı; yalnızca Yayında seçkide (AC-4.2.1-03). */
  selection_link: StageLink | null;
  /** Giriş yapan kullanıcı: tarayıcıdaki kayıtlar ona bağlanır (T-107). */
  viewer_id: string;
  /**
   * SW kopyası için alınan yanıt: 5 dk'lık imzalı kapak adresleri diske girmesin diye `cover_url`
   * hep `null` gelir. Kapaklar önbellekten (ürün kimliğiyle) okunur.
   */
  covers_withheld: boolean;
};

/** SW'nin sayfa kopyasını alırken gönderdiği başlık (public/sw.js · WARM_HEADER ile aynı). */
export const WARM_HEADER = "x-presentation-warm";

/** QR `?via=qr` taşır (kanal sayımı); ekranda yazan bağlantı işaretsizdir (elle yazılır). */
function stage_link(link: { url: string } | null): StageLink | null {
  if (!link) return null;
  return {
    url: link.url,
    display: link.url.replace(/^https?:\/\//, ""),
    qr_svg: qr_svg(`${link.url}?via=qr`),
  };
}

const product_link = (origin: string, code: string | undefined) =>
  stage_link(code ? { url: `${origin}${SHORT_LINK_PATH(code)}` } : null);

/** Sahne ve sunucu görünümünün ortak okuması: Elif'in seçki okumaları + sunum kaydı + kullanıcı. */
async function read_stage_base(selection_id: string) {
  const [detail, items, presentation, viewer] = await Promise.all([
    get_selection_detail(selection_id),
    list_selection_items(selection_id),
    createClient().then((db) => read_stage_presentation(db, selection_id)),
    getSessionUser(),
  ]);
  if (!viewer) return fail(READ_ERROR); // requireProgramTeam'den sonra oturum yoksa okunamaz say
  if (!detail.ok) return detail;
  if (!items.ok) return items;
  if (!presentation.ok) return presentation;
  if (!detail.data) return ok(null);
  const products = items.data.map((item) => ({
    ...item,
    product_id: item.product.id,
    is_public: !item.unpublished,
  }));
  return ok({
    selection: detail.data,
    products,
    presentation: presentation.data,
    viewer_id: viewer.id,
  });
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
  if (!UUID_PATTERN.test(selection_id)) return ok(null);
  const base = await read_stage_base(selection_id);
  if (!base.ok || !base.data) return base as Result<null>;

  const { selection, products, presentation, viewer_id } = base.data;
  const covers_withheld = (await headers()).get(WARM_HEADER) === "1";
  const deck = build_deck(products);
  const [extras, selection_short_link, origin] = await Promise.all([
    createClient().then((db) =>
      read_stage_extras(
        db,
        selection_id,
        deck.map((p) => p.product_id),
      ),
    ),
    selection.status === "published" ? get_short_link_for_selection(selection_id) : null,
    site_origin(),
  ]);
  if (!extras.ok) return extras;
  const { short_codes, summaries } = extras.data;
  return ok({
    selection,
    deck: deck.map(({ product }) => ({
      product_id: product.id,
      name: product.name,
      summary: summaries.get(product.id) ?? null,
      team_name: product.team_name,
      maturity: product.maturity ? MATURITY_LABELS[product.maturity] : null,
      cover_url: covers_withheld ? null : product.cover_url,
      link: product_link(origin, short_codes.get(product.id)),
    })),
    blocked_reason: start_blocked_reason(selection, products),
    presentation,
    selection_link: stage_link(selection_short_link),
    viewer_id,
    covers_withheld,
  });
}

/** Sunucu görünümünün ürünü: adı ve etkinlik notu (yalnızca burada; sahneye gitmez). */
export type PresenterProduct = { product_id: string; name: string; note: string | null };

export type PresenterData = {
  selection: Pick<SelectionDetailData, "id" | "title" | "status">;
  /** Sahnedeki sırayla aynı: vitrindeki ürünler, sunum sırasıyla. */
  deck: PresenterProduct[];
  /** Yayında olmadığı için sunuma alınmayan ürünlerin adları (AC-4.2.5-04). */
  excluded: string[];
  presentation: PresentationSnapshot;
  /** Giriş yapan kullanıcı: tarayıcıdaki kayıtlar ona bağlanır (T-107). */
  viewer_id: string;
};

/** Sunucu görünümü verisi (T-074). Yalnızca Program Ekibi. Notlar `list_selection_items`'tan. */
export async function get_presenter_data(
  selection_id: string,
): Promise<Result<PresenterData | null>> {
  await requireProgramTeam();
  if (!UUID_PATTERN.test(selection_id)) return ok(null);
  const base = await read_stage_base(selection_id);
  if (!base.ok || !base.data) return base as Result<null>;
  const { selection, products, presentation, viewer_id } = base.data;
  return ok({
    selection: { id: selection.id, title: selection.title, status: selection.status },
    deck: build_deck(products).map((p) => ({
      product_id: p.product_id,
      name: p.product.name,
      note: p.note,
    })),
    excluded: products.filter((p) => !p.is_public).map((p) => p.product.name),
    presentation,
    viewer_id,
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
  /** Listedeki kare ikon (T-156): onaylı logo; yoksa kapak. Büyük görsel kapak kalır. */
  icon_url?: string | null;
  /** `/selections/<id>/go/<ürün>`: "Ürün sayfasına git" sayımı bu route'ta yapılır. */
  href: string;
};

/**
 * İstemciye giden görünüm: kapaklar imzalı. Başlık ve tarih de yoklamayla gelir; Yayında seçkide
 * düzenleme sayfa yenilenmeden yansır (T-066 · AC-4.1.3-04).
 */
export type ViewerView = {
  title: string;
  event_date: string;
  phase: ViewerPhase;
  current_product: ViewerProduct | null;
  products: ViewerProduct[];
  remaining_count: number;
};

/** Görünümü istemciye hazırlar. Kapaklar yalnızca burada imzalanır (304'te çağrılmaz). */
export async function to_viewer_view(viewer: SelectionViewer): Promise<ViewerView> {
  const shown = [...(viewer.current_product ? [viewer.current_product] : []), ...viewer.products];
  const db = await createClient();
  const [covers, logos] = await Promise.all([
    sign_covers(db, shown),
    sign_logos(
      db,
      shown.map((p) => p.product_id),
    ),
  ]);
  const to_view = (p: SelectionViewerProduct): ViewerProduct => ({
    product_id: p.product_id,
    name: p.name,
    team_name: p.team_name,
    cover_url: covers.get(p.product_id) ?? null,
    icon_url: logos.get(p.product_id) ?? covers.get(p.product_id) ?? null,
    href: SELECTION_GO_PATH(viewer.selection_id, p.product_id),
  });
  return {
    title: viewer.title,
    event_date: viewer.event_date,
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

/**
 * Ürün ikonu için onaylı logolar (T-156), ürün kimliğine göre imzalı. `public_product_images`
 * yalnız Yayında ve Arşivlendi ürünleri döner; okunamazsa boş döner ve ikon kapakta kalır.
 */
async function sign_logos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("product_id, storage_key")
    .eq("kind", "logo")
    .in("product_id", [...ids]);
  if (error) {
    console.error("[selection] public_product_images (logo):", error.message);
    return new Map();
  }
  const rows = (data ?? []).flatMap((r) =>
    r.product_id && r.storage_key ? [{ id: r.product_id, key: r.storage_key }] : [],
  );
  const urls =
    rows.length > 0
      ? await signStorageKeys(
          supabase,
          rows.map((r) => r.key),
        )
      : null;
  return new Map(rows.flatMap((r) => (urls?.get(r.key) ? [[r.id, urls.get(r.key)!]] : [])));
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
  const [covers, logos] = await Promise.all([
    sign_cover_paths(
      supabase,
      rows.map((row) => row.cover_path),
    ),
    sign_logos(
      supabase,
      rows.map((row) => row.product_id),
    ),
  ]);
  return ok(
    rows.map((row, i) => ({
      product: {
        id: row.product_id,
        name: row.name,
        team_name: row.team_name || null,
        maturity: to_maturity(row.maturity),
        cover_url: covers[i],
        icon_url: logos.get(row.product_id) ?? covers[i],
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
  const [covers, logos] = await Promise.all([
    sign_cover_paths(
      supabase,
      rows.map((row) => row.cover_path),
    ),
    sign_logos(
      supabase,
      rows.map((row) => row.id),
    ),
  ]);
  return ok(
    rows.map((row, i) => ({
      id: row.id,
      name: row.name,
      team_name: row.team_name || null,
      maturity: to_maturity(row.maturity),
      cover_url: covers[i],
      icon_url: logos.get(row.id) ?? covers[i],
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
 * Başlıkta kısmi eşleşen etkin (arşivde olmayan) seçkilerin id ve başlıkları (T-170 · AC-4.1.1-03: aynı
 * başlık yalnız etkin seçkiler arasında engellenir). Tam eşleşme uygulamada `titles.ts · hasSameTitle` ile
 * aranır; en fazla 100 seçki okunur. Bu yalnız ön kontrol ve ad önerisidir: asıl garanti veritabanındaki
 * tekil indekstir. id, aynı id ile tekrar gönderilen seçkinin ya da düzenlenen seçkinin kendisiyle
 * eşleşmemesi için döner.
 */
export async function find_selection_titles(
  title: string,
): Promise<Result<{ id: string; title: string }[]>> {
  await requireProgramTeam();
  const q = title.trim();
  if (!q) return ok([]);
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_selections", {
    p_statuses: SELECTION_STATUSES.filter((status) => status !== "archived"),
    p_q: q,
    p_limit: SAME_TITLE_SCAN_LIMIT,
    p_offset: 0,
  });
  if (error) return read_failure("list_selections", error);
  return ok((data ?? []).map(({ id, title }) => ({ id, title })));
}
