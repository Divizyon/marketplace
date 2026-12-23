import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { listPeriods } from "@/shared/periods/queries";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { listStartedSprints } from "@/shared/sprints/queries";
import { read_collection_area } from "./area";
import { read_color_theme } from "./color-theme";
import { sign_collection_covers } from "./cover-upload";
import type { PositionedProduct } from "./ordering";
import { is_uuid } from "./schemas";
import { is_rule_sort, type SmartContents, type SmartRule } from "./smart-rules";
import {
  COLLECTION_CANDIDATE_LIMIT,
  COLLECTION_LOAD_FAILED,
  COLLECTION_NO_ACCESS,
  is_collection_kind,
  is_collection_status,
  type CollectionContents,
  type CollectionDetail,
  type CollectionKind,
  type CollectionProduct,
  type CollectionStatus,
  type SourceOption,
} from "./types";

/**
 * Koleksiyonun Program Ekibi okumaları (T-125), kullanıcının oturumuyla (RLS). `collection_members`
 * görünümü oturumlu kullanıcıya kapalı olduğu için taslağın ürünleri tablolar ve `public_products`
 * ile okunur. Ziyaretçi okuması (T-129) burada değildir: `public_collections` ve
 * `public_collection_products`.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** PostgREST `in` filtresi adrese yazılır; uzun listeler parçalanır. */
const IN_CHUNK = 100;

const PRODUCT_COLUMNS = "id, name, team_name, maturity, status, published_at, period_id" as const;

export function read_failure(
  scope: string,
  error: { code?: string; message?: string },
): Result<never> {
  if (error.code === "42501") return fail(COLLECTION_NO_ACCESS);
  console.error(`[collection] ${scope}:`, error.code, error.message);
  return fail(COLLECTION_LOAD_FAILED);
}

/** kind ve status check kısıtlı kolonlar, üretilen tipte string (docs/kararlar.md · B-16). */
export function to_codes(row: {
  id: string;
  kind: string;
  status: string;
}): { kind: CollectionKind; status: CollectionStatus } | null {
  if (is_collection_kind(row.kind) && is_collection_status(row.status)) {
    return { kind: row.kind, status: row.status };
  }
  console.error("[collection] bilinmeyen tür ya da durum:", row.id, row.kind, row.status);
  return null;
}

/** Koleksiyon yoksa `null` (sayfa 404 verir). `updated_at` koşullu kayıtta aynen geri gider. */
export async function get_collection(id: string): Promise<Result<CollectionDetail | null>> {
  await requireProgramTeam();
  if (!is_uuid(id)) return ok(null);
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("collections")
    .select(
      "id, slug, title, description, story_markdown, color_theme, area, kind, status, sprint_id, period_id, starts_on, ends_on, is_featured, allow_embed, cover_path, first_published_at, updated_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) return read_failure("collections", error);
  if (!data) return ok(null);
  const codes = to_codes(data);
  if (!codes) return fail(COLLECTION_LOAD_FAILED);
  const { cover_path, ...rest } = data;
  // Kapak gösterilemezse alan "önizlemesi gösterilemiyor" der; ekran yine açılır.
  const cover = cover_path
    ? {
        path: cover_path,
        url: (await sign_collection_covers(supabase, [cover_path])).get(cover_path) ?? null,
      }
    : null;
  return ok({
    ...rest,
    ...codes,
    color_theme: read_color_theme(data.color_theme),
    area: read_collection_area(data.area),
    cover,
  });
}

/** Aynı başlık uyarısı için bütün koleksiyonların başlıkları (AC-8.1.1-04). */
export async function list_collection_titles(): Promise<Result<{ id: string; title: string }[]>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("collections")
    .select("id, title");
  return error ? read_failure("collections.title", error) : ok(data);
}

/** Tema koleksiyonunun satırları, vitrinden kalkmış ürünler dahil; sıra hesabı bunlarla yapılır. */
export async function list_positions(collection_id: string): Promise<Result<PositionedProduct[]>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("collection_products")
    .select("product_id, position")
    .eq("collection_id", collection_id)
    .order("position");
  if (error) return read_failure("collection_products", error);
  // Tema satırında sıra veritabanında zorunludur; tip akıllı koleksiyonun "hariç" satırı için null'dur.
  return ok(data.flatMap((r) => (r.position === null ? [] : [{ ...r, position: r.position }])));
}

/**
 * Koleksiyondaki ürünler, koleksiyon sırasıyla (AC-8.1.1-02, -03). Üyelik sorgu anında hesaplanır:
 * sonradan yayımlanan ürün kendiliğinden girer, yayından kaldırılan düşer (`public_products` yalnız
 * Yayında ve Arşivlendi döner). Akıllı koleksiyonda sabitler başta gelir (`list_smart_contents`).
 */
export async function list_collection_items(
  collection: Pick<CollectionDetail, "id" | "kind" | "sprint_id" | "period_id">,
): Promise<Result<CollectionContents>> {
  await requireProgramTeam();
  const supabase = await createClient();

  if (collection.kind === "theme") {
    const positions = await list_positions(collection.id);
    if (!positions.ok) return positions;
    const items = await read_products(
      supabase,
      positions.data.map((row) => row.product_id),
    );
    if (!items.ok) return items;
    const noted = await with_curator_notes(supabase, collection.id, items.data);
    if (!noted.ok) return noted;
    return ok({
      items: noted.data,
      hidden_count: positions.data.length - items.data.length,
    });
  }

  if (collection.kind === "smart") {
    const smart = await list_smart_contents(collection.id);
    if (!smart.ok) return smart;
    return ok({ items: smart.data.items, hidden_count: smart.data.hidden_pin_ids.length });
  }

  const query = supabase.schema("marketplace").from("public_products").select(PRODUCT_COLUMNS);
  const filtered =
    collection.kind === "sprint" && collection.sprint_id !== null
      ? query.eq("sprint_id", collection.sprint_id)
      : collection.kind === "period" && collection.period_id !== null
        ? query.eq("period_id", collection.period_id)
        : null;
  if (!filtered) return ok({ items: [], hidden_count: 0 });

  // Görünümle aynı sıra (divizyon-veri · collection_members): en yeni dönem, en yeni yayın, kimlik.
  const [products, periods] = await Promise.all([
    filtered.order("published_at", { ascending: false, nullsFirst: false }).order("id"),
    collection.kind === "sprint" ? listPeriods(supabase) : ok([]),
  ]);
  if (products.error) return read_failure("public_products", products.error);
  if (!periods.ok) return periods;
  const rows = newest_period_first(products.data, periods.data);
  const noted = await with_curator_notes(
    supabase,
    collection.id,
    await to_products(supabase, rows),
  );
  return noted.ok ? ok({ items: noted.data, hidden_count: 0 }) : noted;
}

/** Dönemin başlangıcı yeniden eskiye, dönemsizler sonda; aynı dönemde gelen sıra korunur. */
function newest_period_first(
  rows: readonly ProductRow[],
  periods: readonly { id: string; starts_on: string }[],
): ProductRow[] {
  const starts = new Map(periods.map((period) => [period.id, period.starts_on]));
  const start_of = (row: ProductRow) => (row.period_id ? (starts.get(row.period_id) ?? "") : "");
  return [...rows].sort((a, b) => {
    const [x, y] = [start_of(a), start_of(b)];
    return x === y ? 0 : x < y ? 1 : -1;
  });
}

/** Akıllı koleksiyonun kayıtlı kuralı; henüz tanımlanmadıysa `null`. */
export async function get_rule(collection_id: string): Promise<Result<SmartRule | null>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("collection_rules")
    .select("category, platform, maturity, technology, source, sprint_id, period_id, sort_by")
    .eq("collection_id", collection_id)
    .maybeSingle();
  if (error) return read_failure("collection_rules", error);
  if (!data) return ok(null);
  const { sort_by } = data;
  return is_rule_sort(sort_by) ? ok({ ...data, sort_by }) : fail(COLLECTION_LOAD_FAILED);
}

export type CollectionMark = {
  product_id: string;
  is_pinned: boolean;
  is_excluded: boolean;
  position: number | null;
};

/** Akıllı koleksiyonun sabit, hariç ve notlu satırları. */
export async function list_collection_marks(
  collection_id: string,
): Promise<Result<CollectionMark[]>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("collection_products")
    .select("product_id, is_pinned, is_excluded, position")
    .eq("collection_id", collection_id)
    .order("position");
  return error ? read_failure("collection_products", error) : ok(data);
}

/**
 * Kurala uyan ürünler, kuralın sırasıyla. Koşullar ve sıra ziyaretçinin gördüğü görünümle aynıdır
 * (divizyon-veri · `collection_members`); o görünüm oturumlu kullanıcıya kapalı olduğu için burada
 * yeniden yazılır. Biri değişirse öbürü de değişmelidir.
 */
export async function find_rule_matches(
  supabase: Supabase,
  rule: SmartRule,
): Promise<Result<ProductRow[]>> {
  const db = supabase.schema("marketplace");
  let query = db.from("public_products").select(PRODUCT_COLUMNS);
  if (rule.category !== null) query = query.eq("category", rule.category);
  if (rule.maturity !== null) query = query.eq("maturity", rule.maturity);
  if (rule.source !== null) query = query.eq("source", rule.source);
  if (rule.sprint_id !== null) query = query.eq("sprint_id", rule.sprint_id);
  if (rule.period_id !== null) query = query.eq("period_id", rule.period_id);
  if (rule.platform !== null) query = query.contains("platforms", [rule.platform]);
  if (rule.sort_by === "newest") {
    query = query.order("published_at", { ascending: false, nullsFirst: false });
  } else if (rule.sort_by === "updated") {
    query = query.order("updated_at", { ascending: false, nullsFirst: false });
  } else {
    query = query.order("name_sort_tr"); // Türkçe sıralama kuralı kolonun kendisindedir.
  }

  const [products, tagged, periods] = await Promise.all([
    query.order("id"),
    rule.technology === null
      ? null
      : db
          .from("public_product_technologies")
          .select("product_id")
          .eq("technology_code", rule.technology),
    rule.sort_by === "newest" ? listPeriods(supabase) : ok([]),
  ]);
  if (products.error) return read_failure("public_products", products.error);
  if (tagged?.error) return read_failure("public_product_technologies", tagged.error);
  if (!periods.ok) return periods;

  const with_technology = tagged ? new Set(tagged.data.map((row) => row.product_id)) : null;
  const rows = products.data.filter((row) => !with_technology || with_technology.has(row.id));
  return ok(rule.sort_by === "newest" ? newest_period_first(rows, periods.data) : rows);
}

/**
 * Yayım koşulu ve uyarı için kurala uyan ürün sayısı (AC-8.1.2-02, PO kararı 16 Ara 2026). Hariç
 * tutulan ürün sayılmaz; sabitlenen ürün yalnız kurala da uyuyorsa sayılır.
 */
export function count_matches(
  matches: readonly { id: string | null }[],
  marks: readonly CollectionMark[],
): number {
  const excluded = new Set<string | null>(
    marks.filter((mark) => mark.is_excluded).map((mark) => mark.product_id),
  );
  return matches.filter((row) => !excluded.has(row.id)).length;
}

/** Kayıtlı kurala şu an uyan ürün sayısı; kural henüz yoksa 0. */
export async function count_rule_matches(collection_id: string): Promise<Result<number>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const [rule, marks] = await Promise.all([
    get_rule(collection_id),
    list_collection_marks(collection_id),
  ]);
  if (!rule.ok) return rule;
  if (!marks.ok) return marks;
  if (!rule.data) return ok(0);
  const matches = await find_rule_matches(supabase, rule.data);
  return matches.ok ? ok(count_matches(matches.data, marks.data)) : matches;
}

/**
 * Akıllı koleksiyonun ürünleri: sabitler (kurala uymasa da), ardından hariç tutulanlar dışında
 * kurala uyanlar. Okuma anında hesaplanır; kurala uyan ürün kendiliğinden girer, uymayan çıkar.
 */
export async function list_smart_contents(collection_id: string): Promise<Result<SmartContents>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const [rule, marks] = await Promise.all([
    get_rule(collection_id),
    list_collection_marks(collection_id),
  ]);
  if (!rule.ok) return rule;
  if (!marks.ok) return marks;

  const ids_of = (rows: readonly CollectionMark[]) => rows.map((row) => row.product_id);
  const pin_ids = ids_of(marks.data.filter((row) => row.is_pinned));
  const excluded_ids = ids_of(marks.data.filter((row) => row.is_excluded));
  const [matches, pinned, excluded] = await Promise.all([
    rule.data ? find_rule_matches(supabase, rule.data) : ok([]),
    read_products(supabase, pin_ids),
    read_products(supabase, excluded_ids),
  ]);
  if (!matches.ok) return matches;
  if (!pinned.ok) return pinned;
  if (!excluded.ok) return excluded;

  const marked = new Set<string | null>([...pin_ids, ...excluded_ids]);
  const automatic = await to_products(
    supabase,
    matches.data.filter((row) => !marked.has(row.id)),
  );
  const items = await with_curator_notes(supabase, collection_id, [...pinned.data, ...automatic]);
  if (!items.ok) return items;
  const pinned_ids = pinned.data.map((product) => product.id);
  return ok({
    items: items.data,
    pinned_ids,
    hidden_pin_ids: pin_ids.filter((id) => !pinned_ids.includes(id)),
    excluded: excluded.data,
    match_count: count_matches(matches.data, marks.data),
  });
}

/**
 * Ürünlere bu koleksiyondaki küratör notunu ekler (AC-8.1.3-03). Her türde not `collection_products`
 * satırındadır; Sprint ve Dönem'de satır yalnız not için açılır. Okunamayan not boş gösterilmez:
 * kullanıcı notu yok sanıp yenisini yazmasın.
 */
async function with_curator_notes(
  supabase: Supabase,
  collection_id: string,
  items: readonly CollectionProduct[],
): Promise<Result<CollectionProduct[]>> {
  if (items.length === 0) return ok([]);
  const { data, error } = await supabase
    .schema("marketplace")
    .from("collection_products")
    .select("product_id, curator_note")
    .eq("collection_id", collection_id);
  if (error) return read_failure("collection_products.curator_note", error);
  const notes = new Map(data.map((row) => [row.product_id, row.curator_note]));
  return ok(items.map((item) => ({ ...item, curator_note: notes.get(item.id) ?? null })));
}

/**
 * Tema koleksiyonuna eklenebilir ürünler: yalnız Yayında (`list_public_products`). Arama sunucuda
 * PostgreSQL iledir; Türkçe İ/i, I/ı eşleşmesi veritabanındadır.
 */
export async function list_candidates(q: string): Promise<Result<CollectionProduct[]>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_public_products", {
    p_query: q || undefined,
    p_sort: "name",
    p_limit: COLLECTION_CANDIDATE_LIMIT,
    p_offset: 0,
  });
  if (error) return read_failure("list_public_products", error);
  return read_products(
    supabase,
    (data ?? []).map((row) => row.id),
  );
}

/** Formdaki sprint (başlamış olanlar) ve dönem seçenekleri. */
export async function list_source_options(): Promise<
  Result<{ sprints: SourceOption[]; periods: SourceOption[] }>
> {
  await requireProgramTeam();
  const supabase = await createClient();
  const [sprints, periods] = await Promise.all([
    listStartedSprints(supabase),
    listPeriods(supabase),
  ]);
  if (!sprints.ok) return sprints;
  if (!periods.ok) return periods;
  return ok({
    sprints: sprints.data.map(({ id, label }) => ({ value: String(id), label })),
    periods: periods.data.map(({ id, name }) => ({ value: id, label: name })),
  });
}

/** Seçilen sprint ya da dönem seçim listesinde var mı? Sunucu, formdan gelen kimliğe güvenmez. */
export async function source_exists(
  source: { sprint_id: number } | { period_id: string },
): Promise<Result<boolean>> {
  const supabase = await createClient();
  if ("sprint_id" in source) {
    const sprints = await listStartedSprints(supabase);
    return sprints.ok ? ok(sprints.data.some((s) => s.id === source.sprint_id)) : sprints;
  }
  const periods = await listPeriods(supabase);
  return periods.ok ? ok(periods.data.some((p) => p.id === source.period_id)) : periods;
}

export type ProductRow = {
  id: string | null;
  name: string | null;
  team_name: string | null;
  maturity: string | null;
  status: string | null;
  period_id: string | null;
};

/** Verilen ürünlerden vitrinde görünenler, verilen sırayla. */
async function read_products(
  supabase: Supabase,
  ids: readonly string[],
): Promise<Result<CollectionProduct[]>> {
  const rows = new Map<string | null, ProductRow>();
  for (let start = 0; start < ids.length; start += IN_CHUNK) {
    const { data, error } = await supabase
      .schema("marketplace")
      .from("public_products")
      .select(PRODUCT_COLUMNS)
      .in("id", ids.slice(start, start + IN_CHUNK));
    if (error) return read_failure("public_products", error);
    for (const row of data) rows.set(row.id, row);
  }
  return ok(
    await to_products(
      supabase,
      ids.flatMap((id) => rows.get(id) ?? []),
    ),
  );
}

export async function to_products(
  supabase: Supabase,
  rows: readonly ProductRow[],
): Promise<CollectionProduct[]> {
  // Görünüm kolonları tiplerde null olabilir; kimliği ya da adı olmayan satır gösterilmez.
  const shown = rows.flatMap((row) =>
    row.id && row.name ? [{ ...row, id: row.id, name: row.name }] : [],
  );
  const covers = await read_covers(
    supabase,
    shown.map((row) => row.id),
  );
  return shown.map((row) => ({
    id: row.id,
    name: row.name,
    team_name: row.team_name,
    maturity:
      row.maturity !== null && Object.hasOwn(MATURITY_LABELS, row.maturity)
        ? (row.maturity as Maturity)
        : null,
    cover_url: covers.get(row.id) ?? null,
    archived: row.status === "archived",
    curator_note: null,
  }));
}

/** Kapaklar süstür: okunamazsa yer tutucu gösterilir, liste yine açılır. */
async function read_covers(
  supabase: Supabase,
  ids: readonly string[],
): Promise<Map<string, string | null>> {
  const keys = new Map<string, string>();
  for (let start = 0; start < ids.length; start += IN_CHUNK) {
    const { data, error } = await supabase
      .schema("marketplace")
      .from("public_product_images")
      .select("product_id, storage_key, kind")
      .in("kind", ["cover", "logo"])
      .in("product_id", ids.slice(start, start + IN_CHUNK));
    if (error) console.error("[collection] public_product_images:", error.code, error.message);
    // Listede yalnız ikon var: logo varsa logo, yoksa kapak (T-156).
    for (const row of data ?? []) {
      if (!row.product_id || !row.storage_key) continue;
      if (row.kind === "logo" || !keys.has(row.product_id))
        keys.set(row.product_id, row.storage_key);
    }
  }
  const urls = await signStorageKeys(supabase, [...keys.values()]);
  return new Map([...keys].map(([id, key]) => [id, urls.get(key) ?? null]));
}
