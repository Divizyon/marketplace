import {
  MATURITY_LABELS,
  PRODUCT_STATUS_LABELS,
  type Maturity,
  type ProductStatus,
} from "@/shared/product-status";
import type { ReviewQueueFilter, ReviewQueueItem, ReviewQueueOwnerOption } from "./queue-types";

export type PendingProductRow = {
  id: string;
  name: string | null;
  maturity: string | null;
  source: string | null;
  sprint_id: number | null;
  status: string;
  submitted_at: string | null;
  updated_at: string;
  published_at?: string | null;
};

export type PendingRevisionRow = {
  id: string;
  product_id: string;
  status: string;
  submitted_at: string | null;
  updated_at: string;
};

export type RevisionProductRow = {
  id: string;
  name: string | null;
  maturity: string | null;
  source: string | null;
  sprint_id: number | null;
  status: string;
  is_deleted: boolean;
};

export type OwnerUserRow = {
  id: string;
  name: string;
  surname: string;
};

/** Ürünün Ürün Sahibi: `product_members.user_id` ve `ortak.users` ad-soyadı (okunamazsa null). */
export type ProductOwner = {
  userId: string;
  name: string | null;
};

/** Adı okunamayan Ürün Sahibi için filtre seçeneği etiketi. */
export const UNKNOWN_OWNER_LABEL = "Adı görüntülenemiyor";

export type BuildReviewQueueResult = {
  items: ReviewQueueItem[];
  owners: ReviewQueueOwnerOption[];
};

export type BuildReviewQueueInput = {
  pendingProducts: PendingProductRow[];
  pendingRevisions: PendingRevisionRow[];
  revisionProducts: RevisionProductRow[];
  ownersByProductId: ReadonlyMap<string, ProductOwner>;
  sourceLabelsByCode: ReadonlyMap<string, string>;
  /** Başlamış sprintlerin `id → etiket` eşlemesi; liste okunamadıysa boş. */
  sprintLabelsById?: ReadonlyMap<number, string>;
  filter?: ReviewQueueFilter;
};

function toMaturity(value: string | null): Maturity | null {
  return value && Object.hasOwn(MATURITY_LABELS, value) ? (value as Maturity) : null;
}

function toProductStatus(value: string, fallback: ProductStatus): ProductStatus {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, value) ? (value as ProductStatus) : fallback;
}

/** Kullanıcı ad ve soyadını tek metinde birleştirir; boşsa null döner. */
export function formatOwnerName(
  user: Pick<OwnerUserRow, "name" | "surname"> | undefined,
): string | null {
  if (!user) return null;
  const full = `${user.name ?? ""} ${user.surname ?? ""}`.trim();
  return full || null;
}

/**
 * Satırdan T-019 inceleme/önizleme ekranına bağlantı üretir (AC-2.1.1-04).
 * Rota T-019 ile oluşturulacak; ürün başına tek açık revizyon olduğundan `/review/[id]`
 * hem yeni başvuruyu hem güncelleme başvurusunu açar.
 */
export function getReviewItemHref(item: Pick<ReviewQueueItem, "productId">): string {
  return `/review/${item.productId}`;
}

/**
 * Satırlardaki Ürün Sahiplerinden tekil filtre seçenekleri üretir; ada göre (Türkçe) sıralar.
 */
function collectOwnerOptions(items: ReviewQueueItem[]): ReviewQueueOwnerOption[] {
  const labelsByUserId = new Map<string, string>();
  for (const item of items) {
    if (!item.ownerUserId || labelsByUserId.has(item.ownerUserId)) continue;
    labelsByUserId.set(item.ownerUserId, item.ownerName ?? UNKNOWN_OWNER_LABEL);
  }
  return Array.from(labelsByUserId, ([userId, label]) => ({ userId, label })).sort(
    (a, b) => a.label.localeCompare(b.label, "tr") || a.userId.localeCompare(b.userId),
  );
}

function compareSubmittedAtAsc(a: ReviewQueueItem, b: ReviewQueueItem): number {
  const timeA = Date.parse(a.submittedAt);
  const timeB = Date.parse(b.submittedAt);
  const validA = !Number.isNaN(timeA);
  const validB = !Number.isNaN(timeB);

  if (validA && validB && timeA !== timeB) {
    return timeA - timeB;
  }
  if (validA !== validB) {
    return validA ? -1 : 1;
  }
  return a.key.localeCompare(b.key);
}

/**
 * İki kaynaktan (`products.status = 'pending_review'` ve `product_revisions.status = 'pending'`)
 * gelen satırları birleştirir, filtreler ve gönderim tarihine göre en eskiden en yeniye sıralar
 * (AC-2.1.1-02, AC-2.1.1-04).
 *
 * Ürün Sahibi seçenekleri durum, kaynak ve sprint filtrelerinden geçen satırlardan, Ürün Sahibi
 * filtresinden önce üretilir; böylece seçili sahip listede kalır.
 *
 * Sprint filtresi yokken sprint bilgisi olmayan satırlar da listede kalır (Tech Lead, 10 Ara);
 * filtre seçiliyse yalnız `sprint_id` eşleşenler kalır. Revizyon satırında yayındaki ürünün
 * `sprint_id`'si kullanılır.
 */
export function buildReviewQueue({
  pendingProducts,
  pendingRevisions,
  revisionProducts,
  ownersByProductId,
  sourceLabelsByCode,
  sprintLabelsById = new Map(),
  filter = {},
}: BuildReviewQueueInput): BuildReviewQueueResult {
  const revisionProductsById = new Map<string, RevisionProductRow>();
  for (const product of revisionProducts) {
    if (!product.is_deleted) {
      revisionProductsById.set(product.id, product);
    }
  }

  const sprintLabel = (sprintId: number | null) =>
    sprintId === null ? null : (sprintLabelsById.get(sprintId) ?? null);

  const items: ReviewQueueItem[] = [];

  for (const product of pendingProducts) {
    const sourceCode = product.source;
    items.push({
      key: `product:${product.id}`,
      kind: "new_submission",
      // Önceden yayımlanmış bekleyen başvurular kaldırılmış bir üründen gelir.
      isResubmission: product.published_at != null,
      productId: product.id,
      revisionId: null,
      name: product.name?.trim() || "Adsız ürün",
      ownerUserId: ownersByProductId.get(product.id)?.userId ?? null,
      ownerName: ownersByProductId.get(product.id)?.name ?? null,
      submittedAt: product.submitted_at ?? product.updated_at,
      maturity: toMaturity(product.maturity),
      sourceCode,
      sourceLabel: sourceCode ? (sourceLabelsByCode.get(sourceCode) ?? sourceCode) : null,
      sprintId: product.sprint_id,
      sprintLabel: sprintLabel(product.sprint_id),
      productStatus: toProductStatus(product.status, "pending_review"),
    });
  }

  for (const revision of pendingRevisions) {
    const product = revisionProductsById.get(revision.product_id);
    if (!product) continue;

    const sourceCode = product.source;
    items.push({
      key: `revision:${revision.id}`,
      kind: "revision",
      productId: product.id,
      revisionId: revision.id,
      name: product.name?.trim() || "Adsız ürün",
      ownerUserId: ownersByProductId.get(product.id)?.userId ?? null,
      ownerName: ownersByProductId.get(product.id)?.name ?? null,
      submittedAt: revision.submitted_at ?? revision.updated_at,
      maturity: toMaturity(product.maturity),
      sourceCode,
      sourceLabel: sourceCode ? (sourceLabelsByCode.get(sourceCode) ?? sourceCode) : null,
      sprintId: product.sprint_id,
      sprintLabel: sprintLabel(product.sprint_id),
      productStatus: toProductStatus(product.status, "published"),
    });
  }

  const matchingBaseFilters = items.filter((item) => {
    if (filter.status === "pending_review" && item.kind !== "new_submission") return false;
    if (filter.status === "revision" && item.kind !== "revision") return false;
    if (filter.source && item.sourceCode !== filter.source) return false;
    if (filter.sprint !== undefined && item.sprintId !== filter.sprint) return false;
    return true;
  });

  const owners = collectOwnerOptions(matchingBaseFilters);
  const filtered = filter.owner
    ? matchingBaseFilters.filter((item) => item.ownerUserId === filter.owner)
    : matchingBaseFilters;

  return { items: filtered.sort(compareSubmittedAtAsc), owners };
}
