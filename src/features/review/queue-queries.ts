import "server-only";
import { cache } from "react";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { listStartedSprints } from "@/shared/sprints/queries";
import { searchFilter } from "@/shared/ui/list-search";
import {
  buildReviewQueue,
  formatOwnerName,
  type PendingProductRow,
  type ProductOwner,
  type PendingRevisionRow,
  type RevisionProductRow,
} from "./queue";
import type { WaitingItem } from "./queue-summary";
import type { ReviewQueueData, ReviewQueueFilter, ReviewQueueSourceOption } from "./queue-types";

/**
 * İnceleme kuyruğu sorguları (AC-2.1.1-02, AC-2.1.1-03, AC-2.1.1-04).
 *
 * Kuyruk iki kaynaktan oluşur:
 *  1) `marketplace.products` (`status = 'pending_review'`, `is_deleted = false`) — yeni başvurular
 *  2) `marketplace.product_revisions` (`status = 'pending'`) — yayındaki ürün güncellemeleri
 *
 * `select('*')` kullanılmaz; yalnızca tabloda gereken kolonlar okunur.
 */
const PENDING_PRODUCT_COLUMNS =
  "id, name, maturity, source, sprint_id, status, submitted_at, updated_at, published_at" as const;
const PENDING_REVISION_COLUMNS = "id, product_id, status, submitted_at, updated_at" as const;
const REVISION_PRODUCT_COLUMNS =
  "id, name, maturity, source, sprint_id, status, is_deleted" as const;
const OWNER_MEMBER_COLUMNS = "product_id, user_id" as const;
const OWNER_USER_COLUMNS = "id, name, surname" as const;
const SOURCE_COLUMNS = "code, label" as const;

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

const SEARCH_COLUMNS = { text: ["name"], ascii: ["slug"] } as const;

async function fetchSourceOptions(supabase: ServerSupabase): Promise<ReviewQueueSourceOption[]> {
  const { data, error } = await supabase
    .schema("marketplace")
    .from("sources")
    .select(SOURCE_COLUMNS)
    .order("position", { ascending: true });

  if (error) {
    console.error("[review] fetchSourceOptions:", error.message);
    return [];
  }
  return data;
}

/**
 * Ürün Sahibi sütunu ve filtresi (AC-2.1.1-03, AC-2.1.1-04 · PO kararı 7 Ara).
 * Her ürünün `is_owner = true` üyesi `marketplace.product_members` üzerinden bulunur,
 * ad-soyadı `ortak.users` tablosundan eşlenir. Üyelik okunamazsa boş eşleme dönülür;
 * yalnızca `ortak.users` okunamazsa sahip kimliği korunur, ad null kalır. Hatalar loglanır,
 * kuyruk kırılmaz.
 */
async function fetchOwnersByProductId(
  supabase: ServerSupabase,
  productIds: string[],
): Promise<Map<string, ProductOwner>> {
  const owners = new Map<string, ProductOwner>();
  if (productIds.length === 0) return owners;

  const { data: members, error: membersError } = await supabase
    .schema("marketplace")
    .from("product_members")
    .select(OWNER_MEMBER_COLUMNS)
    .in("product_id", productIds)
    .eq("is_owner", true);

  if (membersError) {
    console.error("[review] fetchOwnersByProductId (product_members):", membersError.message);
    return owners;
  }

  const ownerIds = Array.from(new Set(members.map((m) => m.user_id)));
  if (ownerIds.length === 0) return owners;

  const { data: users, error: usersError } = await supabase
    .schema("ortak")
    .from("users")
    .select(OWNER_USER_COLUMNS)
    .in("id", ownerIds);

  if (usersError) {
    console.error("[review] fetchOwnersByProductId (ortak.users):", usersError.message);
  }

  const usersById = new Map((users ?? []).map((u) => [u.id, u]));
  for (const member of members) {
    owners.set(member.product_id, {
      userId: member.user_id.toLowerCase(),
      name: formatOwnerName(usersById.get(member.user_id)),
    });
  }
  return owners;
}

/**
 * Oturumdaki kişinin ekibinde olduğu ürünler ("Kendi ekibiniz" rozeti · PO 10 Ara). Rozet
 * bilgilendirmedir; asıl koruma karar action'larında ve DB'dedir. Okunamazsa boş küme, kuyruk
 * kırılmaz.
 */
async function fetchOwnTeamProductIds(
  supabase: ServerSupabase,
  productIds: string[],
): Promise<Set<string>> {
  if (productIds.length === 0) return new Set();
  const user = await requireUser();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_members")
    .select("product_id")
    .eq("user_id", user.id)
    .in("product_id", productIds);
  if (error) {
    console.error("[review] fetchOwnTeamProductIds (product_members):", error.message);
    return new Set();
  }
  return new Set(data.map((m) => m.product_id));
}

/**
 * İnceleme kuyruğunu okur. Çağırandan önce `requireProgramTeam()` yetki kontrolü yapılmış olmalıdır.
 *
 * Sprint filtresi seçenekleri ürün formuyla aynı başlamış sprint listesidir (`shared/sprints`,
 * Tech Lead 10 Ara). Liste okunamazsa kuyruk kırılmaz: `sprints` null döner ve URL'deki sprint
 * filtresi yok sayılır. Listede olmayan sprint kimliği de yok sayılır; böylece uygulanan filtre
 * seçili seçenekle her zaman aynıdır.
 */
export async function listReviewQueue(
  filter: ReviewQueueFilter = {},
): Promise<Result<ReviewQueueData>> {
  const supabase = await createClient();

  const search = filter.q ? searchFilter(filter.q, SEARCH_COLUMNS) : null;
  const includePendingProducts = filter.status !== "revision";
  const includeRevisions = filter.status !== "pending_review";

  const [sources, sprintsResult, pendingProductsResult, pendingRevisionsResult] = await Promise.all(
    [
      fetchSourceOptions(supabase),
      listStartedSprints(supabase),
      includePendingProducts
        ? (() => {
            const query = supabase
              .schema("marketplace")
              .from("products")
              .select(PENDING_PRODUCT_COLUMNS)
              .eq("status", "pending_review")
              .eq("is_deleted", false);
            return (search ? query.or(search) : query).order("submitted_at", {
              ascending: true,
              nullsFirst: false,
            });
          })()
        : Promise.resolve({ data: [] as PendingProductRow[], error: null }),
      includeRevisions
        ? supabase
            .schema("marketplace")
            .from("product_revisions")
            .select(PENDING_REVISION_COLUMNS)
            .eq("status", "pending")
            .order("submitted_at", { ascending: true, nullsFirst: false })
        : Promise.resolve({ data: [] as PendingRevisionRow[], error: null }),
    ],
  );

  if (pendingProductsResult.error) {
    console.error("[review] listReviewQueue (products):", pendingProductsResult.error.message);
    return fail("İnceleme kuyruğu şu an yüklenemiyor.");
  }

  if (pendingRevisionsResult.error) {
    console.error(
      "[review] listReviewQueue (product_revisions):",
      pendingRevisionsResult.error.message,
    );
    return fail("İnceleme kuyruğu şu an yüklenemiyor.");
  }

  const pendingProducts: PendingProductRow[] = pendingProductsResult.data;
  const pendingRevisions: PendingRevisionRow[] = pendingRevisionsResult.data;

  const revisionProductIds = Array.from(new Set(pendingRevisions.map((r) => r.product_id)));
  let revisionProducts: RevisionProductRow[] = [];

  if (revisionProductIds.length > 0) {
    const revisionQuery = supabase
      .schema("marketplace")
      .from("products")
      .select(REVISION_PRODUCT_COLUMNS)
      .in("id", revisionProductIds)
      .eq("is_deleted", false);
    const { data, error } = await (search ? revisionQuery.or(search) : revisionQuery);

    if (error) {
      console.error("[review] listReviewQueue (revision products):", error.message);
      return fail("İnceleme kuyruğu şu an yüklenemiyor.");
    }
    revisionProducts = data;
  }

  const allProductIds = Array.from(
    new Set([...pendingProducts.map((p) => p.id), ...revisionProducts.map((p) => p.id)]),
  );
  const [ownersByProductId, ownTeamProductIds] = await Promise.all([
    fetchOwnersByProductId(supabase, allProductIds),
    fetchOwnTeamProductIds(supabase, allProductIds),
  ]);
  const sourceLabelsByCode = new Map(sources.map((s) => [s.code, s.label]));
  const sprints = sprintsResult.ok ? sprintsResult.data : null;
  const sprintLabelsById = new Map((sprints ?? []).map((s) => [s.id, s.label]));
  const appliedFilter: ReviewQueueFilter =
    filter.sprint !== undefined && !sprintLabelsById.has(filter.sprint)
      ? { ...filter, sprint: undefined }
      : filter;

  const { items, owners } = buildReviewQueue({
    pendingProducts,
    pendingRevisions,
    revisionProducts,
    ownersByProductId,
    sourceLabelsByCode,
    sprintLabelsById,
    filter: appliedFilter,
  });

  return ok({
    items: items.map((item) => ({ ...item, isOwnTeam: ownTeamProductIds.has(item.productId) })),
    sources,
    owners,
    sprints,
    filter: appliedFilter,
  });
}

const WAITING_REVISION_COLUMNS =
  `${PENDING_REVISION_COLUMNS}, products(${REVISION_PRODUCT_COLUMNS})` as const;

/**
 * Bekleyen işlerin hafif okuması (T-198): karşılama kartı ve Hesap sekmesi. Program Ekibi değilse
 * `null`. Filtre seçenekleri, sahipler ve görseller okunmaz; satırları `/review` ile aynı
 * `buildReviewQueue` eler ve sıralar, sayı bu yüzden paneldeki toplamla aynıdır. Her sayfada
 * çalışır; aynı istekte tek sonuç paylaşılır (`cache`).
 */
export const read_waiting_queue = cache(async (): Promise<Result<WaitingItem[]> | null> => {
  if (!(await canViewProgramPanel())) return null;
  const db = (await createClient()).schema("marketplace");
  const [products, revisions] = await Promise.all([
    db
      .from("products")
      .select(PENDING_PRODUCT_COLUMNS)
      .eq("status", "pending_review")
      .eq("is_deleted", false),
    db.from("product_revisions").select(WAITING_REVISION_COLUMNS).eq("status", "pending"),
  ]);
  const error = products.error ?? revisions.error;
  if (error || !products.data || !revisions.data) {
    console.error("[review] read_waiting_queue:", error?.message);
    return fail("İnceleme kuyruğu şu an yüklenemiyor.");
  }
  const { items } = buildReviewQueue({
    pendingProducts: products.data,
    pendingRevisions: revisions.data,
    revisionProducts: revisions.data.flatMap((revision) => revision.products ?? []),
    ownersByProductId: new Map(),
    sourceLabelsByCode: new Map(),
  });
  return ok(items.map(({ productId, name, submittedAt }) => ({ productId, name, submittedAt })));
});
