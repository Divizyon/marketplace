import "server-only";
import { createClient } from "@/lib/supabase/server";
import { countMissingInfo } from "@/shared/product-rules/missing-info.server";
import { countPendingComments } from "./comments/rpc";
import { listPastPeriodProductIdsRpc } from "./past-products/rpc";

const exact = { count: "exact", head: true } as const;
type Client = Awaited<ReturnType<typeof createClient>>;

async function read_count(request: PromiseLike<{ count: number | null; error: unknown }>) {
  const { count, error } = await request;
  return error || typeof count !== "number" ? null : count;
}

async function sum_counts(left: Promise<number | null>, right: Promise<number | null>) {
  const values = await Promise.all([left, right]);
  const [first, second] = values;
  return first === null || second === null ? null : first + second;
}

async function count_past(client: Client) {
  const { data: ids, error } = await listPastPeriodProductIdsRpc(client);
  if (error || !ids) return null;
  const db = client.schema("marketplace");
  // İşaretli ürünler (taslaklar dahil) ve yalnız pasif ekip nedeniyle yönetilenler.
  let passive = db
    .from("products")
    .select("id,teams!inner(id)", exact)
    .eq("is_deleted", false)
    .neq("status", "draft")
    .eq("teams.is_active", false);
  if (!ids.length) return read_count(passive);
  passive = passive.not("id", "in", `(${ids.join(",")})`);
  return sum_counts(
    read_count(db.from("products").select("id", exact).eq("is_deleted", false).in("id", ids)),
    read_count(passive),
  );
}

async function count_selections(client: Client) {
  // list_selections toplam döndürmez. Her RPC sayfasını gövdesiz say.
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const count = await read_count(
      client.schema("marketplace").rpc(
        "list_selections",
        {
          p_limit: limit,
          p_offset: offset,
        },
        exact,
      ),
    );
    if (count === null) return null;
    if (count < limit) return offset + count;
  }
}

type Session = ReturnType<typeof createClient>;

function load(client: Session, query: (session: Client) => Promise<number | null>) {
  return client.then(query).catch(() => null);
}

function products(session: Client) {
  return session.schema("marketplace").from("products").select("id", exact).eq("is_deleted", false);
}

/** Karar bekleyen işler. Çağıran Program Ekibi yetkisini önceden kontrol eder. */
export function waiting_counts(client: Session = createClient()) {
  return {
    queue: load(client, (session) =>
      sum_counts(
        read_count(products(session).eq("status", "pending_review")),
        read_count(
          session
            .schema("marketplace")
            .from("product_revisions")
            .select("id,products!inner(id)", exact)
            .eq("status", "pending")
            .eq("products.is_deleted", false),
        ),
      ),
    ),
    comments: countPendingComments(),
  };
}

/** ReviewPanel, isProgramTeam kontrolünden sonra çağırır. Her sekme ayrı yüklenir. */
export function review_counts() {
  const client = createClient();
  return {
    ...waiting_counts(client),
    published: load(client, (session) => read_count(products(session).eq("status", "published"))),
    missing: countMissingInfo().then(
      (result) => (result.ok ? result.data.total : null),
      () => null,
    ),
    selections: load(client, count_selections),
    collections: load(client, (session) =>
      read_count(session.schema("marketplace").from("collections").select("id", exact)),
    ),
    periods: load(client, (session) =>
      read_count(session.schema("marketplace").rpc("list_periods", {}, exact)),
    ),
    teams: load(client, (session) =>
      read_count(session.schema("marketplace").from("teams").select("id", exact)),
    ),
    past: load(client, count_past),
  };
}
