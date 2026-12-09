import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { RevisionImage } from "@/shared/revision/revision-fields";
import { getOpenRevision, getPublishedRevisionValues } from "./revision-queries";
import type { OpenRevision, PublishedRevisionSource } from "./revision-queries";
import { currentRevisionImages, withRevisionImages } from "./revision-images";
import { saveProductRevision } from "./revision-rpc";
import type { RevisionVersion } from "./revision-types";

/**
 * Yayındaki üründe görsel listesini taslak revizyona yazar (T-008 · AC-1.2.1-07). Yükleme route'u
 * (image-upload.ts) ve görsel action'ları (revision-image-actions.ts) kullanır. Yetki (oturum ve
 * `requireProductMember`) ÇAĞIRANDA denetlenir; burada ürün durumu, açık revizyon ve sürüm denetlenir.
 *
 * `save_product_revision` `changes`'i tamamen değiştirir. Görsel kaydı bu yüzden açık taslağın
 * görsel dışı anahtarlarını korur (metin formunun kaydı da `images`'ı korur · saveRevision).
 * Kayıt, istemcinin bildiği revizyon sürümüne koşulludur; ilk kayıtta sürüm `null`.
 */

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** Kayıtlı taslak revizyon: sürümü ve en az bir değişiklik içerip içermediği. */
export type SavedRevisionInfo = RevisionVersion & { hasChanges: boolean };

export const REVISION_IMAGE_MESSAGES = {
  notFound: "Ürün bulunamadı.",
  notPublished:
    "Bu ürün yayında değil; görsel güncellemesi yalnızca yayındaki üründe yapılır. Sayfayı yenileyin.",
  locked:
    "Güncelleme incelemede; görseller Program Ekibi karar verene kadar değiştirilemez. Değişiklik için güncellemeyi geri çekin.",
  conflict:
    "Bu güncelleme başka bir yerde daha yeni kaydedilmiş ya da incelemeye gönderilmiş. Üzerine yazılmadı; sayfayı yenileyip tekrar deneyin.",
  invalid:
    "Görsel listesi kaydedilemedi: dosyalardan biri bulunamadı ya da liste kurallara uymuyor. Sayfayı yenileyip tekrar deneyin.",
  noChanges: "Görseller yayındaki sürümle aynı; kaydedilecek değişiklik yok.",
  failed: "Görseller şu an kaydedilemedi. Lütfen tekrar deneyin.",
} as const;

export type RevisionImageContext = {
  published: PublishedRevisionSource;
  /** Açık taslak revizyon; yoksa `null` (incelemedeki revizyon bağlam oluşturmaz: kilitli). */
  draft: OpenRevision | null;
  /** Düzenlenen liste: taslaktaki öneri, yoksa yayındaki liste. */
  images: RevisionImage[];
  /**
   * İstemcinin bildiği tam taslak sürümü (`null` = açık revizyon yok). Kayıt bu değere koşullu
   * yapılır; sunucunun az önce okuduğu sürüme değil (aynı milisaniyedeki farklı sürüm ezilmesin).
   */
  revisionUpdatedAt: string | null;
};

export type RevisionImageFailure = { ok: false; status: number; error: string };

/**
 * Ürünün yayındaki değerlerini ve açık revizyonunu okur, görsel düzenlemesine açık mı denetler.
 * `revisionUpdatedAt`: istemcinin bildiği taslak sürümü (`null` = açık revizyon yok). Bilinen sürüm
 * güncel değilse çakışma: başka sekmenin kaydını eski listeyle ezmemek için birleştirme yapılmaz.
 *
 * Sürümler METİN olarak, tam eşitlikle karşılaştırılır: PostgreSQL zamanı mikrosaniye taşır,
 * `Date.parse` milisaniyeye indirir ve aynı milisaniyedeki iki farklı sürümü eşit sayardı. Okuma ve
 * RPC sonucu PostgREST'ten aynı biçimde gelir. Asıl koşul yine veritabanındadır: kayıt istemcinin
 * bildiği değerle gönderilir (`saveRevisionImageList`).
 */
export async function loadRevisionImageContext(
  productId: string,
  revisionUpdatedAt: string | null,
): Promise<{ ok: true; data: RevisionImageContext } | RevisionImageFailure> {
  const [published, open] = await Promise.all([
    getPublishedRevisionValues(productId),
    getOpenRevision(productId),
  ]);
  if (!published.ok) return { ok: false, status: 500, error: published.error };
  if (published.data.kind === "not_found") {
    return { ok: false, status: 404, error: REVISION_IMAGE_MESSAGES.notFound };
  }
  const product = published.data.product;
  if (product.status !== "published") {
    return { ok: false, status: 409, error: REVISION_IMAGE_MESSAGES.notPublished };
  }
  if (!open.ok) return { ok: false, status: 500, error: open.error };
  const revision = open.data;
  if (revision?.status === "pending") {
    return { ok: false, status: 409, error: REVISION_IMAGE_MESSAGES.locked };
  }
  const known = revision
    ? revisionUpdatedAt !== null && revision.updated_at === revisionUpdatedAt
    : revisionUpdatedAt === null;
  if (!known) return { ok: false, status: 409, error: REVISION_IMAGE_MESSAGES.conflict };

  return {
    ok: true,
    data: {
      published: product,
      draft: revision,
      images: currentRevisionImages(product.values.images, revision?.changes),
      revisionUpdatedAt,
    },
  };
}

/**
 * Önerilen tam listeyi taslak revizyona kaydeder. Liste yayındakiyle aynıysa `images` anahtarı
 * çıkarılır. Açık revizyon yokken hiçbir değişiklik yoksa kayıt açılmaz.
 */
export async function saveRevisionImageList(
  supabase: SupabaseClient,
  context: RevisionImageContext,
  proposed: readonly RevisionImage[],
): Promise<{ ok: true; revision: SavedRevisionInfo } | RevisionImageFailure> {
  const { changes, changed_fields } = withRevisionImages(
    context.draft?.changes ?? {},
    context.published.values.images,
    proposed,
  );
  if (!context.draft && changed_fields.length === 0) {
    return { ok: false, status: 409, error: REVISION_IMAGE_MESSAGES.noChanges };
  }

  // Önkoşul istemcinin bildiği tam sürümdür (Tech Lead incelemesi, #79).
  const result = await saveProductRevision(
    supabase,
    context.published.id,
    context.revisionUpdatedAt,
    changes,
  );
  if (result.ok) {
    return { ok: true, revision: { ...result.data, hasChanges: changed_fields.length > 0 } };
  }
  // 23505: aynı anda başka bir açık revizyon oluştu (ürün başına tek açık revizyon) → çakışma.
  if (result.kind === "conflict" || result.error.code === "23505") {
    return { ok: false, status: 409, error: REVISION_IMAGE_MESSAGES.conflict };
  }
  // 22023: check_revision_images (dosya yok, başka ürünün klasörü, sınır, tekrar).
  if (result.error.code === "22023") {
    return { ok: false, status: 422, error: REVISION_IMAGE_MESSAGES.invalid };
  }
  console.error(
    "[product-submission] saveRevisionImageList · save_product_revision:",
    result.error.message,
  );
  return { ok: false, status: 500, error: REVISION_IMAGE_MESSAGES.failed };
}
