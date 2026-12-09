import "server-only";
import { randomUUID } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { requireProductMember } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { IMAGE_BUCKET } from "@/shared/product-images/bucket";
import { SIGNED_URL_TTL_SECONDS } from "@/shared/product-images/signed-urls";
import type { ProductStatus } from "@/shared/product-status";
import { processImage } from "./image-processing";
import { toImageViews, toRevisionImageViews, type ImageRow } from "./image-queries";
import {
  canUploadImages,
  COVER_POSITION,
  GALLERY_LIMITS,
  IMAGE_MESSAGES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_PRODUCT,
} from "./image-rules";
import {
  parseImageUpload,
  parseRevisionVersionField,
  type ParsedImageUpload,
} from "./image-schemas";
import type { ImageUploadResponse } from "./image-types";
import { addRevisionImage } from "./revision-images";
import { loadRevisionImageContext, saveRevisionImageList } from "./revision-image-save";

/** Route handler'a dönen sonuç: HTTP durumu ve JSON gövde. */
export type ImageUploadOutcome = { status: number; body: ImageUploadResponse };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * FormData'nın getirdiği ek bayt payı (sınır, alan adları, kırpma alanları). Content-Length bu
 * payla birlikte sınırı aşıyorsa gövde hiç okunmaz.
 */
const FORM_OVERHEAD_BYTES = 64 * 1024;

const MESSAGES = {
  notFound: "Ürün bulunamadı.",
  unauthenticated: "Oturumunuz sona ermiş. Lütfen yeniden giriş yapın.",
  forbidden: "Bu ürüne görsel yükleme yetkiniz yok.",
  notUploadable:
    "Bu üründe şu an görsel yüklenemez. Görseller Taslak, Yayından Kaldırıldı ve Yayında ürünlerde yüklenebilir.",
  storageDenied:
    "Görsel kaydedilemedi: ürün şu an görsel yüklemeye açık değil (ör. güncellemesi incelemede).",
  invalidForm: "Yükleme isteği okunamadı. Lütfen tekrar deneyin.",
  failed: "Görsel şu an yüklenemedi. Lütfen tekrar deneyin.",
} as const;

/**
 * Görsel yükleme (US-1.2.1 · AC-1.2.1-01…04, ADR v8 §4.3, docs/kararlar.md · B-14).
 * `app/(team)/products/[id]/images/route.ts` bu fonksiyonu çağırır; route handler incedir.
 *
 *  1) oturum (yoksa 401) → ürün ekibi üyeliği `requireProductMember` (değilse 403)
 *  2) ürün durumu: Taslak ve Yayından Kaldırıldı (Tech Lead, 5 Ara); Yayında ise revizyon yolu
 *     (`uploadRevisionImage`, T-008 · AC-1.2.1-07); diğerleri 409
 *  3) istek biçimi; kapak varsa ya da galeri doluysa dosya işlenmeden 409
 *  4) `processImage`: boyut (≤ 4 MB), içerik, kapakta 16:9 alan ve en az 1280×720, uzun kenar
 *     ≤ 2.000 px, EXIF temizliği (422)
 *  5) bucket'a yazma (kullanıcının oturumuyla, upsert yok, yeni uuid)
 *  6) `product_images` satırı. Eklenemezse az önce yazılan dosya silinir (Storage yalnızca
 *     kayıtlı olmayan dosyanın silinmesine izin verir).
 *
 * İşlem kaydı yazılmaz: Taslak/Yayından Kaldırıldı üründe görsel satırları ekip tarafından doğrudan
 * RLS ile yazılır, `activity_log` yalnızca veritabanı fonksiyonlarından eklenir (ADR v8 §4.2 ·
 * Yazma yolları).
 */
export async function uploadProductImage(
  productId: string,
  request: Request,
): Promise<ImageUploadOutcome> {
  if (!UUID.test(productId)) return failure(404, MESSAGES.notFound);

  const user = await getSessionUser();
  if (!user) return failure(401, MESSAGES.unauthenticated);
  try {
    await requireProductMember(productId);
  } catch (error) {
    unstable_rethrow(error);
    log("requireProductMember", error);
    return failure(403, MESSAGES.forbidden);
  }

  const supabase = await createClient();
  const product = await supabase
    .schema("marketplace")
    .from("products")
    .select("status")
    .eq("id", productId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (product.error) {
    log("products", product.error.message);
    return failure(500, MESSAGES.failed);
  }
  if (!product.data) return failure(404, MESSAGES.notFound);
  // status: check kısıtlı kolon, üretilen tipte string (docs/kararlar.md · B-16).
  const status = product.data.status as ProductStatus;
  if (status === "published") return uploadRevisionImage(productId, request);
  if (!canUploadImages(status)) {
    return failure(409, MESSAGES.notUploadable);
  }

  const read = await readUpload(request);
  if (!read.ok) return read.outcome;
  const { kind, file, crop } = read.upload;

  const existing = await supabase
    .schema("marketplace")
    .from("product_images")
    .select("kind, position")
    .eq("product_id", productId);
  if (existing.error) {
    log("product_images", existing.error.message);
    return failure(500, MESSAGES.failed);
  }
  const gallery = existing.data.filter((r) => r.kind === "gallery");
  if (kind === "cover" && existing.data.some((r) => r.kind === "cover")) {
    return failure(409, IMAGE_MESSAGES.coverExists);
  }
  if (kind === "gallery" && gallery.length >= GALLERY_LIMITS.max) {
    return failure(409, IMAGE_MESSAGES.galleryFull);
  }
  if (existing.data.length >= MAX_IMAGES_PER_PRODUCT) {
    return failure(409, IMAGE_MESSAGES.productFull);
  }

  const processed = await processImage(Buffer.from(await file.arrayBuffer()), kind, crop);
  if (!processed.ok) return failure(422, processed.error);
  const image = processed.data;

  // Yol: <product_id>/<uuid>.<uzantı> (product_images_storage_key_path); dosya değişmez.
  const storageKey = `${productId}/${randomUUID()}.${image.extension}`;
  const bucket = supabase.storage.from(IMAGE_BUCKET);
  const upload = await bucket.upload(storageKey, image.buffer, {
    contentType: image.contentType,
    upsert: false,
    // Önbellek imzalı URL'nin ömrünü aşmamalı (ADR v8 §4.3); Storage varsayılanı 3600 sn.
    cacheControl: String(SIGNED_URL_TTL_SECONDS),
  });
  if (upload.error) {
    log("storage.upload", upload.error.message);
    // Storage kuralı (can_upload_product_image) reddederse 403 döner: ör. onay bekleyen revizyon.
    return upload.error.status === 403
      ? failure(403, MESSAGES.storageDenied)
      : failure(500, MESSAGES.failed);
  }

  // Galeri sırası: mevcut en büyük + 1 (1'den başlar). position'da benzersizlik yok; istemci
  // dosyaları sırayla gönderir, sıra değiştirme T-008'de.
  const position =
    kind === "cover"
      ? COVER_POSITION
      : Math.max(COVER_POSITION, ...gallery.map((r) => r.position)) + 1;
  const inserted = await supabase
    .schema("marketplace")
    .from("product_images")
    .insert({ product_id: productId, kind, position, storage_key: storageKey })
    .select("id, kind, position, storage_key")
    .single();
  if (inserted.error) {
    log("product_images.insert", inserted.error.message);
    const removed = await bucket.remove([storageKey]);
    if (removed.error) log("storage.remove", removed.error.message);
    return insertFailure(inserted.error.code);
  }

  const [view] = await toImageViews(supabase, [inserted.data as ImageRow]);
  return { status: 201, body: { ok: true, image: view } };
}

/**
 * Yayındaki üründe yükleme (T-008 · AC-1.2.1-07, ADR v8 §4.4). Oturum ve üyelik çağıranda denetlendi.
 *
 *  1) istek biçimi ve istemcinin bildiği taslak revizyon sürümü (`revision_updated_at`)
 *  2) ürün yayında, revizyon incelemede değil, sürüm güncel (`loadRevisionImageContext`); kapak
 *     varsa ya da galeri doluysa dosya işlenmeden 409 (sayım önerilen listeye göre)
 *  3) işleme ve bucket'a yazma (taslaktakiyle aynı: yeni uuid, upsert yok)
 *  4) `product_images`'a SATIR EKLENMEZ: dosya önerilen tam listeye eklenir ve taslak revizyona
 *     kaydedilir (`save_product_revision`). Kayıt olmazsa az önce yazılan dosya silinir.
 *
 * Canlı liste ve vitrin onaya kadar değişmez; Storage okuma kuralı revizyon dosyasını vitrine açmaz.
 */
async function uploadRevisionImage(
  productId: string,
  request: Request,
): Promise<ImageUploadOutcome> {
  const read = await readUpload(request);
  if (!read.ok) return read.outcome;
  const { kind, file, crop } = read.upload;
  if (read.revisionUpdatedAt === undefined) return failure(400, MESSAGES.invalidForm);

  const context = await loadRevisionImageContext(productId, read.revisionUpdatedAt);
  if (!context.ok) return failure(context.status, context.error);
  // Sayım önerilen listeye göre; dosya adı henüz yok, yer tutucuyla denenir.
  const room = addRevisionImage(context.data.images, kind, "");
  if (!room.ok) return failure(409, room.error);

  const processed = await processImage(Buffer.from(await file.arrayBuffer()), kind, crop);
  if (!processed.ok) return failure(422, processed.error);
  const image = processed.data;

  const supabase = await createClient();
  const storageKey = `${productId}/${randomUUID()}.${image.extension}`;
  const bucket = supabase.storage.from(IMAGE_BUCKET);
  const upload = await bucket.upload(storageKey, image.buffer, {
    contentType: image.contentType,
    upsert: false,
    cacheControl: String(SIGNED_URL_TTL_SECONDS),
  });
  if (upload.error) {
    log("revision · storage.upload", upload.error.message);
    // can_upload_product_image: ör. revizyon bu arada incelemeye gönderildi.
    return upload.error.status === 403
      ? failure(403, MESSAGES.storageDenied)
      : failure(500, MESSAGES.failed);
  }

  const added = addRevisionImage(context.data.images, kind, storageKey);
  const saved = added.ok
    ? await saveRevisionImageList(supabase, context.data, added.images)
    : ({ ok: false, status: 409, error: added.error } as const);
  if (!saved.ok) {
    // Dosya hiçbir listede değil; silinebilir (can_delete_product_image).
    const removed = await bucket.remove([storageKey]);
    if (removed.error) log("revision · storage.remove", removed.error.message);
    return failure(saved.status, saved.error);
  }

  const entry = added.ok ? added.images.find((i) => i.storage_key === storageKey) : undefined;
  const [view] = await toRevisionImageViews(supabase, entry ? [entry] : []);
  if (!view) return failure(500, MESSAGES.failed);
  return { status: 201, body: { ok: true, image: view, revision: saved.revision } };
}

type ReadUpload =
  | { ok: true; upload: ParsedImageUpload; revisionUpdatedAt: string | null | undefined }
  | { ok: false; outcome: ImageUploadOutcome };

/** Gövdeyi okur ve biçimi doğrular; Content-Length sınırı aşıyorsa gövde hiç okunmaz. */
async function readUpload(request: Request): Promise<ReadUpload> {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_IMAGE_BYTES + FORM_OVERHEAD_BYTES) {
    return { ok: false, outcome: failure(413, IMAGE_MESSAGES.tooLarge) };
  }
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return { ok: false, outcome: failure(400, MESSAGES.invalidForm) };
  }
  const parsed = parseImageUpload(formData);
  if (!parsed.ok) return { ok: false, outcome: failure(400, parsed.error) };
  if (parsed.data.file.size > MAX_IMAGE_BYTES) {
    return { ok: false, outcome: failure(413, IMAGE_MESSAGES.tooLarge) };
  }
  return {
    ok: true,
    upload: parsed.data,
    revisionUpdatedAt: parseRevisionVersionField(formData),
  };
}

/** Veritabanı hata kodu → kullanıcı mesajı (eşzamanlı ikinci yükleme bu kısıtlara takılır). */
function insertFailure(code: string | undefined): ImageUploadOutcome {
  switch (code) {
    case "23505": // product_images_one_cover_idx: üründe tek kapak
      return failure(409, IMAGE_MESSAGES.coverExists);
    case "23514": // product_images_limits tetikleyicisi: galeri en fazla 8
      return failure(409, IMAGE_MESSAGES.galleryFull);
    case "42501": // RLS: ürün artık Taslak/Yayından Kaldırıldı değil
      return failure(409, MESSAGES.notUploadable);
    default:
      return failure(500, MESSAGES.failed);
  }
}

function failure(status: number, error: string): ImageUploadOutcome {
  return { status, body: { ok: false, error } };
}

function log(step: string, error: unknown) {
  console.error(
    `[product-submission] uploadProductImage · ${step}:`,
    error instanceof Error ? error.message : error,
  );
}
