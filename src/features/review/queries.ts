import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { searchFilter } from "@/shared/ui/list-search";
import { get_last_published_at } from "./republish/queries";
import type { ArchivedProduct, PublishedProduct } from "./types";

const PRODUCT_COLUMNS = "id, name, slug, updated_at, published_at, maturity" as const;

/** Yayındaki ve arşivdeki listelerde sayfa başına satır sayısı. */
export const PUBLISHED_PAGE_SIZE = 5;

/** `page` verilirse yalnız o sayfanın satırları (1'den başlar) okunur. */
function page_range(page: number) {
  const from = (page - 1) * PUBLISHED_PAGE_SIZE;
  return [from, from + PUBLISHED_PAGE_SIZE - 1] as const;
}

/** Ürün adı ve slug araması: sunucuda, Türkçe İ/i, I/ı uyumlu (`shared/ui/list-search`). */
const SEARCH_COLUMNS = { text: ["name"], ascii: ["slug"] } as const;

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Oturumdaki kişinin ekibinde olduğu ürünler (PO 10 Ara: kendi ekibinin ürününe karar veremez).
 * Program Ekibi product_members satırlarını RLS ile okur (dev'de doğrulandı, 9 Ara). Tek sorgu;
 * hata olursa null: liste yüklenmez, yanlış düğme gösterilmez.
 */
async function own_team_product_ids(
  supabase: ServerClient,
  product_ids: string[],
): Promise<Set<string> | null> {
  if (product_ids.length === 0) return new Set();
  const user = await requireUser();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_members")
    .select("product_id")
    .eq("user_id", user.id)
    .in("product_id", product_ids);
  if (error) {
    console.error("[review] product_members (kendi ekibi):", error.message);
    return null;
  }
  return new Set(data.map(({ product_id }) => product_id));
}

export async function list_published_products(
  q = "",
  page?: number,
): Promise<Result<PublishedProduct[]>> {
  await requireProgramTeam();

  const supabase = await createClient();
  // shortcut: Program Ekibi'nin ilk yayındaki ürünler listesinde sayfalama yok.
  const query = supabase
    .schema("marketplace")
    .from("products")
    .select(`${PRODUCT_COLUMNS}, product_revisions(status)`)
    .eq("status", "published")
    .eq("is_deleted", false)
    .eq("product_revisions.status", "pending");
  const searched = q ? query.or(searchFilter(q, SEARCH_COLUMNS)) : query;
  const ordered = searched.order("published_at", { ascending: false });
  const { data, error } = await (page ? ordered.order("id").range(...page_range(page)) : ordered);

  if (error) {
    console.error("[review] list_published_products:", error.message);
    return fail("Yayındaki ürünler şu an yüklenemiyor.");
  }

  const ids = data.map(({ id }) => id);
  const [last, own_team] = await Promise.all([
    get_last_published_at(ids),
    own_team_product_ids(supabase, ids),
  ]);
  if (!own_team) return fail("Yayındaki ürünler şu an yüklenemiyor.");
  const last_by_id = last.ok ? last.data : {};
  return ok(
    data.map(({ product_revisions, ...product }) => ({
      ...product,
      is_own_team: own_team.has(product.id),
      has_pending_revision: product_revisions.length > 0,
      last_published_at: last_by_id[product.id] ?? null,
    })),
  );
}

export async function list_archived_products(
  q = "",
  page?: number,
): Promise<Result<ArchivedProduct[]>> {
  await requireProgramTeam();

  const supabase = await createClient();
  // shortcut: yayındaki ürünler listesi gibi sayfalama yok.
  const query = supabase
    .schema("marketplace")
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("status", "archived")
    .eq("is_deleted", false);
  const searched = q ? query.or(searchFilter(q, SEARCH_COLUMNS)) : query;
  const ordered = searched.order("updated_at", { ascending: false });
  const { data, error } = await (page ? ordered.order("id").range(...page_range(page)) : ordered);

  if (error) {
    console.error("[review] list_archived_products:", error.message);
    return fail("Arşivlenmiş ürünler şu an yüklenemiyor.");
  }

  const own_team = await own_team_product_ids(
    supabase,
    data.map(({ id }) => id),
  );
  if (!own_team) return fail("Arşivlenmiş ürünler şu an yüklenemiyor.");
  return ok(data.map((product) => ({ ...product, is_own_team: own_team.has(product.id) })));
}

/** Yayındaki ürün sayısı (aramaya uyanlar); okunamazsa null. */
export async function count_published_products(q = ""): Promise<number | null> {
  return count_products("published", q);
}

/** Arşivdeki ürün sayısı (aramaya uyanlar); okunamazsa null, sayfa kırılmaz. */
export async function count_archived_products(q = ""): Promise<number | null> {
  return count_products("archived", q);
}

async function count_products(status: "published" | "archived", q: string): Promise<number | null> {
  await requireProgramTeam();

  const supabase = await createClient();
  const query = supabase
    .schema("marketplace")
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("status", status)
    .eq("is_deleted", false);
  const { count, error } = await (q ? query.or(searchFilter(q, SEARCH_COLUMNS)) : query);
  if (error) {
    console.error(`[review] count_${status}_products:`, error.message);
    return null;
  }
  return count;
}
