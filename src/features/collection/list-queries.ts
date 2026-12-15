import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { ok, type Result } from "@/shared/result";
import type { CollectionListFilter } from "./list";
import { read_failure, to_codes } from "./queries";
import type { CollectionKind, CollectionListItem } from "./types";

/**
 * Yönetim listesinin okuması (T-128 · AC-8.1.4-04), kullanıcının oturumuyla (RLS). Üyelik görünümü
 * (`collection_members`) oturumlu kullanıcıya kapalı olduğu için sayılar burada toplanır;
 * tek sorguda veren veritabanı fonksiyonu eklenince ona geçilir. Sayılar ek bilgidir: okunamazsa liste yine açılır.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Page<T> = PromiseLike<{
  data: T[] | null;
  error: { code?: string; message?: string } | null;
}>;

/** PostgREST bir yanıtta en fazla 1000 satır döner; fazlası sessizce kesilir. */
const PAGE_SIZE = 1000;

/** Bütün satırlar, sayfa sayfa; hata olursa `null`. Sorgu benzersiz bir sırayla gelmelidir. */
async function read_all<T>(
  scope: string,
  page: (from: number, to: number) => Page<T>,
): Promise<T[] | null> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error || !data) {
      console.error(`[collection] ${scope}:`, error?.code, error?.message);
      return null;
    }
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/** Filtreye uyan koleksiyonlar, son işlem gören önce. */
export async function list_collections(
  filter: CollectionListFilter,
): Promise<Result<CollectionListItem[]>> {
  await requireProgramTeam();
  const supabase = await createClient();
  let query = supabase
    .schema("marketplace")
    .from("collections")
    .select(
      "id, title, kind, status, sprint_id, period_id, starts_on, ends_on, is_featured, updated_at",
    );
  if (filter.statuses.length > 0) query = query.in("status", filter.statuses);
  if (filter.kinds.length > 0) query = query.in("kind", filter.kinds);
  const { data, error } = await query.order("id");
  if (error) return read_failure("collections", error);
  if (data.length === 0) return ok([]);

  const rows = data.flatMap((row) => {
    const codes = to_codes(row);
    return codes ? [{ ...row, ...codes }] : [];
  });
  const [count_products, views, activity] = await Promise.all([
    read_product_counter(supabase),
    read_views(supabase),
    Promise.all(rows.map((row) => read_last_activity(supabase, row.id))),
  ]);
  const items = rows.map(({ sprint_id, period_id, updated_at, ...row }, index) => ({
    ...row,
    product_count: count_products({ id: row.id, kind: row.kind, sprint_id, period_id }),
    view_count: views && (views.get(row.id) ?? 0),
    last_activity_at: latest(updated_at, activity[index]),
  }));
  return ok(items.sort((a, b) => Date.parse(b.last_activity_at) - Date.parse(a.last_activity_at)));
}

type Source = {
  id: string;
  kind: CollectionKind;
  sprint_id: number | null;
  period_id: string | null;
};

/**
 * Koleksiyon başına vitrinde görünen ürün sayısı (arşivlenen dahil), düzenleme ekranındaki listeyle
 * aynı kuralla. Akıllı türün kuralı T-126'dadır; sayısı şimdilik `null`.
 */
async function read_product_counter(supabase: Supabase): Promise<(c: Source) => number | null> {
  const db = supabase.schema("marketplace");
  const [products, members] = await Promise.all([
    read_all("public_products.count", (from, to) =>
      db.from("public_products").select("id, sprint_id, period_id").order("id").range(from, to),
    ),
    read_all("collection_products.count", (from, to) =>
      db
        .from("collection_products")
        .select("collection_id, product_id")
        .order("collection_id")
        .order("product_id")
        .range(from, to),
    ),
  ]);
  const visible = new Set(products?.map((product) => product.id));
  return ({ id, kind, sprint_id, period_id }) => {
    if (!products || kind === "smart") return null;
    if (kind === "sprint") return products.filter((p) => p.sprint_id === sprint_id).length;
    if (kind === "period") return products.filter((p) => p.period_id === period_id).length;
    return (
      members?.filter((m) => m.collection_id === id && visible.has(m.product_id)).length ?? null
    );
  };
}

/** Koleksiyon başına bütün günlerin ve kanalların (sayfa, QR, gömme) görüntülenme toplamı. */
async function read_views(supabase: Supabase): Promise<Map<string, number> | null> {
  const rows = await read_all("collection_daily_stats", (from, to) =>
    supabase
      .schema("marketplace")
      .from("collection_daily_stats")
      .select("collection_id, views")
      .order("collection_id")
      .order("day")
      .order("channel")
      .range(from, to),
  );
  if (!rows) return null;
  const totals = new Map<string, number>();
  for (const { collection_id, views } of rows) {
    totals.set(collection_id, (totals.get(collection_id) ?? 0) + views);
  }
  return totals;
}

/**
 * Son işlem: ürün ekleme, çıkarma ve sıralama `collections.updated_at`'i ilerletmez ama işlem
 * geçmişine yazılır.
 */
async function read_last_activity(supabase: Supabase, id: string): Promise<string | null> {
  const { data, error } = await supabase
    .schema("marketplace")
    .from("collection_activity_log")
    .select("created_at")
    .eq("collection_id", id)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) console.error("[collection] collection_activity_log:", error.code, error.message);
  return data?.created_at ?? null;
}

function latest(updated_at: string, activity: string | null): string {
  return activity !== null && Date.parse(activity) > Date.parse(updated_at) ? activity : updated_at;
}
