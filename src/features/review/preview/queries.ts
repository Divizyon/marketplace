import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  MATURITY_LABELS,
  PRODUCT_STATUS_LABELS,
  type Maturity,
  type ProductStatus,
} from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { resolvePreviewState } from "./review-state";
import type { LinkCheckStatus, PreviewLink, PreviewMember, ReviewPreviewLookup } from "./types";

const LOAD_ERROR = "Önizleme şu an yüklenemiyor.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ana tablolar okunur, vitrin görünümleri değil: görünümler yalnızca yayındaki ürünleri içerir.
 * Hedef tasarımdaki `get_review_item` RPC'si dev'de yok (envanter v2.1); gelince buradaki okumalar
 * onunla değiştirilir. Görsel, bağlantı ve ekip okumalarının Program Ekibi RLS'i dev'de teyit
 * bekliyor (README · T-019): izin yoksa RLS satırları süzer ve liste boş döner.
 */
const PRODUCT_COLUMNS =
  "id, slug, name, status, maturity, updated_at, video_url, product_links(link_type, title, url, check_status, checked_at), product_images(id, kind, position), product_members(user_id, project_role, is_owner, created_at)" as const;

const REVISION_COLUMNS = "id, status, submitted_at" as const;

function isProductStatus(value: string): value is ProductStatus {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, value);
}

function toMaturity(value: string | null): Maturity | null {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value) ? (value as Maturity) : null;
}

function toCheckStatus(value: string | null): LinkCheckStatus | null {
  return value === "ok" || value === "failed" ? value : null;
}

type DictionaryResult = {
  data: { code: string; label: string; position?: number }[] | null;
  error: { message: string } | null;
};

/** Sözlük okunamazsa önizleme durmaz; etiket yerine kod gösterilir. */
function readDictionary(name: string, result: DictionaryResult) {
  if (result.error) console.error(`[review] getReviewPreview ${name}:`, result.error.message);
  return result.data ?? [];
}

/**
 * İnceleme önizlemesi (US-2.2.1). Yalnızca Program Ekibi (AC-2.2.1-02): yetki her okumadan önce
 * `lib/auth` ile denetlenir. Önizleme ürünü herkese açık yapmaz; hiçbir şey yazmaz.
 * `productId` = `products.id`. Silinmiş ya da bulunamayan ürün `not_found`.
 */
export async function getReviewPreview(productId: string): Promise<Result<ReviewPreviewLookup>> {
  await requireProgramTeam();
  if (!UUID.test(productId)) return ok({ kind: "not_found" });

  const supabase = await createClient();
  const db = supabase.schema("marketplace");

  const product = await db
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("id", productId)
    .eq("is_deleted", false)
    .maybeSingle();

  if (product.error) {
    console.error("[review] getReviewPreview products:", product.error.message);
    return fail(LOAD_ERROR);
  }
  if (!product.data) return ok({ kind: "not_found" });
  const row = product.data;
  // status: check kısıtlı kolon, üretilen tipte string (B-16).
  if (!isProductStatus(row.status)) {
    console.error("[review] getReviewPreview: bilinmeyen durum", row.status);
    return fail(LOAD_ERROR);
  }

  const memberIds = row.product_members.map((m) => m.user_id);

  const [revision, linkTypes, projectRoles, users] = await Promise.all([
    // Revizyon yalnızca yayındaki üründe anlamlıdır. Ürün başına en fazla bir açık revizyon var;
    // en son oluşturulan, geri çekilmiş olsa da durumu bildirmek için okunur.
    row.status === "published"
      ? db
          .from("product_revisions")
          .select(REVISION_COLUMNS)
          .eq("product_id", productId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    db.from("link_types").select("code, label, position"),
    db.from("project_roles").select("code, label"),
    // VARSAYIM: ekip adları ortak.users'tan; ziyaretçiye görünürlük kararı açık (Profil görünürlük
    // izni, AGENTS.md · Açık konular). Okunamazsa adlar boş kalır, önizleme durmaz.
    memberIds.length
      ? supabase.schema("ortak").from("users").select("id, name, surname").in("id", memberIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (revision.error) {
    console.error("[review] getReviewPreview product_revisions:", revision.error.message);
    return fail(LOAD_ERROR);
  }
  if (users.error) console.error("[review] getReviewPreview ortak.users:", users.error.message);

  const linkTypeRows = readDictionary("link_types", linkTypes);
  const linkLabels = new Map(linkTypeRows.map((t) => [t.code, t.label]));
  const linkOrder = new Map(linkTypeRows.map((t) => [t.code, t.position ?? 0]));
  const roleLabels = new Map(
    readDictionary("project_roles", projectRoles).map((r) => [r.code, r.label]),
  );
  const names = new Map(
    (users.data ?? []).map((u) => [u.id, [u.name, u.surname].filter(Boolean).join(" ") || null]),
  );

  const links: PreviewLink[] = row.product_links
    .map((link) => ({
      link_type: link.link_type,
      label: linkLabels.get(link.link_type) ?? link.link_type,
      title: link.title,
      url: link.url,
      check_status: toCheckStatus(link.check_status),
      checked_at: link.checked_at,
    }))
    .sort(
      (a, b) =>
        (linkOrder.get(a.link_type) ?? Number.MAX_SAFE_INTEGER) -
        (linkOrder.get(b.link_type) ?? Number.MAX_SAFE_INTEGER),
    );

  const members: PreviewMember[] = [...row.product_members]
    .sort(
      (a, b) => Number(b.is_owner) - Number(a.is_owner) || a.created_at.localeCompare(b.created_at),
    )
    .map((m) => ({
      user_id: m.user_id,
      name: names.get(m.user_id) ?? null,
      project_role_label: m.project_role
        ? (roleLabels.get(m.project_role) ?? m.project_role)
        : null,
      is_owner: m.is_owner,
    }));

  const latestRevision = revision.data;

  return ok({
    kind: "found",
    preview: {
      product: {
        id: row.id,
        slug: row.slug,
        name: row.name,
        status: row.status,
        maturity: toMaturity(row.maturity),
        updated_at: row.updated_at,
        video_url: row.video_url,
      },
      state: resolvePreviewState(row.status, latestRevision?.status ?? null),
      revision: latestRevision
        ? {
            id: latestRevision.id,
            status: latestRevision.status,
            submitted_at: latestRevision.submitted_at,
          }
        : null,
      // TODO(önkoşul task — shared): imzalı URL. Repoda görsel URL'si üreten kod yok; bucket adı
      // tahmin edilmez.
      images: [...row.product_images]
        .sort((a, b) => a.position - b.position)
        .map((image) => ({ id: image.id, kind: image.kind, position: image.position, url: null })),
      links,
      members,
    },
  });
}
