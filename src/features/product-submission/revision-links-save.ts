import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { RevisionLink } from "@/shared/revision/revision-fields";
import type { ProductLinksDraft } from "./links-types";
import { currentRevisionLinks, currentRevisionVideo, withRevisionLinks } from "./revision-links";
import {
  getOpenRevision,
  getPublishedRevisionValues,
  type OpenRevision,
  type PublishedRevisionSource,
} from "./revision-queries";
import { saveProductRevision } from "./revision-rpc";
import type { RevisionVersion } from "./revision-types";

/**
 * Yayındaki üründe bağlantı ve video önerisini taslak revizyona yazar (T-009 · AC-1.2.2-06).
 * Görsel revizyonunun (revision-image-save.ts) kalıbı: yetki (oturum ve `requireProductMember`)
 * ÇAĞIRANDA denetlenir; burada ürün durumu, açık revizyon ve istemcinin bildiği sürüm denetlenir.
 *
 * `save_product_revision` `changes`'i tamamen değiştirir: bağlantı kaydı açık taslağın diğer
 * anahtarlarını (metin alanları, görseller) korur. Kayıt istemcinin bildiği revizyon sürümüne
 * koşulludur; ilk kayıtta sürüm `null` (açık revizyon yok).
 */

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export const REVISION_LINK_MESSAGES = {
  notFound: "Ürün bulunamadı.",
  notPublished:
    "Bu ürün yayında değil; bağlantı güncellemesi yalnızca yayındaki üründe yapılır. Sayfayı yenileyin.",
  locked:
    "Güncelleme incelemede; bağlantılar Program Ekibi karar verene kadar değiştirilemez. Değişiklik için güncellemeyi geri çekin.",
  conflict:
    "Bu güncelleme başka bir yerde daha yeni kaydedilmiş ya da incelemeye gönderilmiş. Üzerine yazılmadı; sayfayı yenileyip değişikliklerinizi tekrar uygulayın.",
  invalid:
    "Bağlantılar kaydedilemedi: bağlantılar, video ya da taslaktaki diğer öneriler kurallara uymuyor. Sayfayı yenileyip tekrar deneyin.",
  noChanges: "Bağlantılar ve video yayındaki sürümle aynı; kaydedilecek değişiklik yok.",
  failed: "Bağlantılar şu an kaydedilemedi. Lütfen tekrar deneyin.",
} as const;

export type RevisionLinksContext = {
  published: PublishedRevisionSource;
  /** Açık taslak revizyon; yoksa `null`. */
  draft: OpenRevision | null;
  /** Düzenlenen değerler: taslaktaki öneri, yoksa yayındaki. */
  links: RevisionLink[];
  video_url: string | null;
  /** İstemcinin bildiği taslak sürümü (`null` = açık revizyon yok); kayıt buna koşulludur. */
  revisionUpdatedAt: string | null;
};

export type RevisionLinksFailure = { ok: false; error: string };

/**
 * Yayındaki değerleri ve açık revizyonu okur, bağlantı düzenlemesine açık mı denetler. Bilinen sürüm
 * güncel değilse çakışma: başka sekmenin kaydı eski listeyle ezilmez. Sürümler METİN olarak tam
 * eşitlikle karşılaştırılır (revision-image-save.ts'teki not).
 */
export async function loadRevisionLinksContext(
  productId: string,
  revisionUpdatedAt: string | null,
): Promise<{ ok: true; data: RevisionLinksContext } | RevisionLinksFailure> {
  const [published, open] = await Promise.all([
    getPublishedRevisionValues(productId),
    getOpenRevision(productId),
  ]);
  if (!published.ok) return { ok: false, error: published.error };
  if (published.data.kind === "not_found") {
    return { ok: false, error: REVISION_LINK_MESSAGES.notFound };
  }
  const product = published.data.product;
  if (product.status !== "published") {
    return { ok: false, error: REVISION_LINK_MESSAGES.notPublished };
  }
  if (!open.ok) return { ok: false, error: open.error };
  const revision = open.data;
  if (revision?.status === "pending") return { ok: false, error: REVISION_LINK_MESSAGES.locked };
  const known = revision
    ? revisionUpdatedAt !== null && revision.updated_at === revisionUpdatedAt
    : revisionUpdatedAt === null;
  if (!known) return { ok: false, error: REVISION_LINK_MESSAGES.conflict };

  return {
    ok: true,
    data: {
      published: product,
      draft: revision,
      links: currentRevisionLinks(product.values.links, revision?.changes),
      video_url: currentRevisionVideo(product.values.video_url, revision?.changes),
      revisionUpdatedAt,
    },
  };
}

/**
 * Önerilen bağlantıları ve videoyu taslak revizyona kaydeder. Yayındakiyle aynı olan anahtar
 * çıkarılır. Açık revizyon yokken hiçbir değişiklik yoksa revizyon açılmaz.
 */
export async function saveRevisionLinks(
  supabase: SupabaseClient,
  context: RevisionLinksContext,
  proposed: ProductLinksDraft,
): Promise<
  | { ok: true; revision: RevisionVersion & { hasChanges: boolean }; links: RevisionLink[] }
  | RevisionLinksFailure
> {
  const { changes, changed_fields } = withRevisionLinks(
    context.draft?.changes ?? {},
    { links: context.published.values.links, video_url: context.published.values.video_url },
    proposed,
  );
  if (!context.draft && changed_fields.length === 0) {
    return { ok: false, error: REVISION_LINK_MESSAGES.noChanges };
  }

  const result = await saveProductRevision(
    supabase,
    context.published.id,
    context.revisionUpdatedAt,
    changes,
  );
  if (result.ok) {
    return {
      ok: true,
      revision: { ...result.data, hasChanges: changed_fields.length > 0 },
      links: currentRevisionLinks(context.published.values.links, changes),
    };
  }
  // 23505: aynı anda başka bir açık revizyon oluştu (ürün başına tek açık revizyon) → çakışma.
  if (result.kind === "conflict" || result.error.code === "23505") {
    return { ok: false, error: REVISION_LINK_MESSAGES.conflict };
  }
  // 22023: check_revision_changes (bağlantı listesi, video biçimi ya da taşınan görsel listesi).
  if (result.error.code === "22023") return { ok: false, error: REVISION_LINK_MESSAGES.invalid };
  console.error(
    "[product-submission] saveRevisionLinks · save_product_revision:",
    result.error.message,
  );
  return { ok: false, error: REVISION_LINK_MESSAGES.failed };
}
