import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import {
  buildReviewQueue,
  formatApplicantName,
  type PendingProductRow,
  type PendingRevisionRow,
  type RevisionProductRow,
} from "./queue";
import type { ReviewQueueData, ReviewQueueFilter, ReviewQueueSourceOption } from "./types";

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
  "id, name, maturity, source, status, submitted_at, updated_at" as const;
const PENDING_REVISION_COLUMNS = "id, product_id, status, submitted_at, updated_at" as const;
const REVISION_PRODUCT_COLUMNS = "id, name, maturity, source, status, is_deleted" as const;
const OWNER_MEMBER_COLUMNS = "product_id, user_id" as const;
const OWNER_USER_COLUMNS = "id, name, surname" as const;
const SOURCE_COLUMNS = "code, label" as const;

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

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
 * VARSAYIM (T-018 · AC-2.1.1-03): "Başvuran ekip" sütunu için PO kararı bekleniyor.
 * Geçici olarak her ürünün `is_owner = true` üyesi `marketplace.product_members` üzerinden
 * bulunup `ortak.users` tablosundan ad-soyadı eşlenir. Okuma hatasında kuyruk kırılmaz;
 * loglanır ve boş eşleme dönülür.
 */
async function fetchOwnerNamesByProductId(
  supabase: ServerSupabase,
  productIds: string[],
): Promise<Map<string, string>> {
  const ownerNames = new Map<string, string>();
  if (productIds.length === 0) return ownerNames;

  const { data: members, error: membersError } = await supabase
    .schema("marketplace")
    .from("product_members")
    .select(OWNER_MEMBER_COLUMNS)
    .in("product_id", productIds)
    .eq("is_owner", true);

  if (membersError) {
    console.error("[review] fetchOwnerNamesByProductId (product_members):", membersError.message);
    return ownerNames;
  }

  const ownerIds = Array.from(new Set(members.map((m) => m.user_id)));
  if (ownerIds.length === 0) return ownerNames;

  const { data: users, error: usersError } = await supabase
    .schema("ortak")
    .from("users")
    .select(OWNER_USER_COLUMNS)
    .in("id", ownerIds);

  if (usersError) {
    console.error("[review] fetchOwnerNamesByProductId (ortak.users):", usersError.message);
    return ownerNames;
  }

  const usersById = new Map(users.map((u) => [u.id, u]));
  for (const member of members) {
    const formatted = formatApplicantName(usersById.get(member.user_id));
    if (formatted) {
      ownerNames.set(member.product_id, formatted);
    }
  }
  return ownerNames;
}

/**
 * İnceleme kuyruğunu okur. Çağırandan önce `requireProgramTeam()` yetki kontrolü yapılmış olmalıdır.
 */
export async function listReviewQueue(
  filter: ReviewQueueFilter = {},
): Promise<Result<ReviewQueueData>> {
  const supabase = await createClient();

  const includePendingProducts = filter.status !== "revision";
  const includeRevisions = filter.status !== "pending_review";

  const [sources, pendingProductsResult, pendingRevisionsResult] = await Promise.all([
    fetchSourceOptions(supabase),
    includePendingProducts
      ? supabase
          .schema("marketplace")
          .from("products")
          .select(PENDING_PRODUCT_COLUMNS)
          .eq("status", "pending_review")
          .eq("is_deleted", false)
          .order("submitted_at", { ascending: true, nullsFirst: false })
      : Promise.resolve({ data: [] as PendingProductRow[], error: null }),
    includeRevisions
      ? supabase
          .schema("marketplace")
          .from("product_revisions")
          .select(PENDING_REVISION_COLUMNS)
          .eq("status", "pending")
          .order("submitted_at", { ascending: true, nullsFirst: false })
      : Promise.resolve({ data: [] as PendingRevisionRow[], error: null }),
  ]);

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
    const { data, error } = await supabase
      .schema("marketplace")
      .from("products")
      .select(REVISION_PRODUCT_COLUMNS)
      .in("id", revisionProductIds)
      .eq("is_deleted", false);

    if (error) {
      console.error("[review] listReviewQueue (revision products):", error.message);
      return fail("İnceleme kuyruğu şu an yüklenemiyor.");
    }
    revisionProducts = data;
  }

  const allProductIds = Array.from(
    new Set([...pendingProducts.map((p) => p.id), ...revisionProducts.map((p) => p.id)]),
  );
  const ownerNamesByProductId = await fetchOwnerNamesByProductId(supabase, allProductIds);
  const sourceLabelsByCode = new Map(sources.map((s) => [s.code, s.label]));

  const items = buildReviewQueue({
    pendingProducts,
    pendingRevisions,
    revisionProducts,
    ownerNamesByProductId,
    sourceLabelsByCode,
    filter,
  });

  return ok({ items, sources });
}
