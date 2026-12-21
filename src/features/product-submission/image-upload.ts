import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { requireProductMember } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { FORM_OVERHEAD_BYTES } from "@/shared/images/rules";
import { IMAGE_BUCKET } from "@/shared/product-images/bucket";
import { SIGNED_URL_TTL_SECONDS } from "@/shared/product-images/signed-urls";
import type { ProductStatus } from "@/shared/product-status";
import type { RevisionImage } from "@/shared/revision/revision-fields";
import { processImage } from "./image-processing";
import { toImageViews, toRevisionImageViews, type ImageRow } from "./image-queries";
import {
  canUploadImages,
  COVER_POSITION,
  GALLERY_LIMITS,
  IMAGE_MESSAGES,
  LOGO_POSITION,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_PRODUCT,
} from "./image-rules";
import {
  IMAGE_UPLOAD_FIELDS,
  parseImageUpload,
  parseRevisionVersionField,
  type ParsedImageUpload,
} from "./image-schemas";
import type { ImageUploadResponse } from "./image-types";
import { addRevisionImage } from "./revision-images";
import { loadRevisionImageContext, saveRevisionImageList } from "./revision-image-save";
import { getOpenRevision } from "./revision-queries";
import { isUuid } from "./team-schemas";

/** Route handler'a dönen sonuç: HTTP durumu ve JSON gövde. */
export type ImageUploadOutcome = { status: number; body: ImageUploadResponse };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
 *  3) istek biçimi; daha önce kaydedilmiş yükleme döndürülür. Yeni kapak/galeri sınırı denetlenir.
 *  4) `processImage`: boyut (≤ 4 MB), içerik, kapakta 3:1 alan ve en az 1500×500, uzun kenar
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
  if (status !== "published" && !canUploadImages(status)) {
    return failure(409, MESSAGES.notUploadable);
  }

  const read = await readUpload(request);
  if (!read.ok) return read.outcome;
  const { kind, file, crop } = read.upload;
  const bytes = Buffer.from(await file.arrayBuffer());
  const uploadId = read.uploadId
    ? identifyUpload(productId, user.id, read.uploadId, kind, crop, bytes)
    : null;

  if (status === "published") {
    return uploadRevisionImage(productId, supabase, read, bytes, uploadId);
  }

  const existing = await supabase
    .schema("marketplace")
    .from("product_images")
    .select("id, kind, position, storage_key")
    .eq("product_id", productId);
  if (existing.error) {
    log("product_images", existing.error.message);
    return failure(500, MESSAGES.failed);
  }
  const replay = uploadId && existing.data.find((row) => row.id === uploadId);
  if (replay) return savedProductImage(supabase, replay, 200);
  const gallery = existing.data.filter((r) => r.kind === "gallery");
  if (kind === "cover" && existing.data.some((r) => r.kind === "cover")) {
    return failure(409, IMAGE_MESSAGES.coverExists);
  }
  if (kind === "logo" && existing.data.some((r) => r.kind === "logo")) {
    return failure(409, IMAGE_MESSAGES.logoExists);
  }
  if (kind === "gallery" && gallery.length >= GALLERY_LIMITS.max) {
    return failure(409, IMAGE_MESSAGES.galleryFull);
  }
  // Logo 9 görsel sınırına sayılmaz (T-156).
  if (
    kind !== "logo" &&
    existing.data.filter((r) => r.kind !== "logo").length >= MAX_IMAGES_PER_PRODUCT
  ) {
    return failure(409, IMAGE_MESSAGES.productFull);
  }

  const processed = await processImage(bytes, kind, crop);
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
      : kind === "logo"
        ? LOGO_POSITION
        : Math.max(COVER_POSITION, ...gallery.map((r) => r.position)) + 1;
  const inserted = await supabase
    .schema("marketplace")
    .from("product_images")
    .insert({
      ...(uploadId ? { id: uploadId } : {}),
      product_id: productId,
      kind,
      position,
      storage_key: storageKey,
    })
    .select("id, kind, position, storage_key")
    .single();
  if (inserted.error) {
    const replay = uploadId
      ? await supabase
          .schema("marketplace")
          .from("product_images")
          .select("id, kind, position, storage_key")
          .eq("product_id", productId)
          .eq("id", uploadId)
          .maybeSingle()
      : null;
    if (replay?.data?.storage_key !== storageKey) {
      const removed = await bucket.remove([storageKey]);
      if (removed.error) log("storage.remove", removed.error.message);
    }
    if (replay?.data) return savedProductImage(supabase, replay.data, 200);
    log("product_images.insert", inserted.error.message);
    return insertFailure(inserted.error.code, kind);
  }

  return savedProductImage(supabase, inserted.data, 201);
}

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

async function savedProductImage(
  supabase: SupabaseClient,
  row: ImageRow,
  status: 200 | 201,
): Promise<ImageUploadOutcome> {
  const [image] = await toImageViews(supabase, [row]);
  return { status, body: { ok: true, image } };
}

/** Aynı dosya denemesi aynı kayda gider. Kimlik başka kullanıcı, ürün veya içerikle paylaşılmaz. */
function identifyUpload(
  productId: string,
  userId: string,
  id: string,
  kind: ParsedImageUpload["kind"],
  crop: ParsedImageUpload["crop"],
  bytes: Buffer,
): string {
  const hex = createHash("sha256")
    .update(JSON.stringify([productId, userId, id, kind, crop]))
    .update(bytes)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Yayındaki üründe yükleme (T-008 · AC-1.2.1-07, ADR v8 §4.4). Oturum ve üyelik çağıranda denetlendi.
 *
 *  1) istemcinin bildiği taslak revizyon sürümü (`revision_updated_at`)
 *  2) önceki denemede kayıt varsa görsel döner. Yeni kayıt için sürüm ve sınırlar denetlenir.
 *  3) işleme ve bucket'a yazma (deneme kimliğine bağlı yol, upsert yok)
 *  4) `product_images`'a SATIR EKLENMEZ: dosya önerilen tam listeye eklenir ve taslak revizyona
 *     kaydedilir (`save_product_revision`). Tekrar aynı dosya yolunu kullanır.
 *
 * Canlı liste ve vitrin onaya kadar değişmez; Storage okuma kuralı revizyon dosyasını vitrine açmaz.
 */
async function uploadRevisionImage(
  productId: string,
  supabase: SupabaseClient,
  read: Extract<ReadUpload, { ok: true }>,
  bytes: Buffer,
  uploadId: string | null,
): Promise<ImageUploadOutcome> {
  const { kind, crop } = read.upload;
  if (read.revisionUpdatedAt === undefined) return failure(400, MESSAGES.invalidForm);

  const prefix = uploadId ? `${productId}/${uploadId}.` : null;
  const context = await loadRevisionImageContext(productId, read.revisionUpdatedAt);
  if (!context.ok) {
    const replay =
      prefix && context.status === 409
        ? await findRevisionUpload(supabase, productId, prefix)
        : null;
    return replay ?? failure(context.status, context.error);
  }
  const replay = prefix && context.data.images.find((row) => row.storage_key.startsWith(prefix));
  if (replay) return savedRevisionImage(supabase, replay);
  // Sayım önerilen listeye göre; dosya adı henüz yok, yer tutucuyla denenir.
  const room = addRevisionImage(context.data.images, kind, "");
  if (!room.ok) return failure(409, room.error);

  const processed = await processImage(bytes, kind, crop);
  if (!processed.ok) return failure(422, processed.error);
  const image = processed.data;

  const storageKey = `${prefix ?? `${productId}/${randomUUID()}.`}${image.extension}`;
  const bucket = supabase.storage.from(IMAGE_BUCKET);
  const upload = await bucket.upload(storageKey, image.buffer, {
    contentType: image.contentType,
    upsert: false,
    cacheControl: String(SIGNED_URL_TTL_SECONDS),
  });
  const alreadyStored =
    prefix && (upload.error?.status === 409 || upload.error?.statusCode === "409");
  if (upload.error && !alreadyStored) {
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
    if (prefix) {
      const replay = await findRevisionUpload(supabase, productId, prefix);
      if (replay) return replay;
      // Eşzamanlı tekrar aynı dosyayı kaydediyor olabilir. Sonraki deneme dosyayı yeniden kullanır.
    } else {
      const removed = await bucket.remove([storageKey]);
      if (removed.error) log("revision · storage.remove", removed.error.message);
    }
    return failure(saved.status, saved.error);
  }

  const entry = added.ok ? added.images.find((i) => i.storage_key === storageKey) : undefined;
  const [view] = await toRevisionImageViews(supabase, entry ? [entry] : []);
  if (!view) return failure(500, MESSAGES.failed);
  return { status: 201, body: { ok: true, image: view, revision: saved.revision } };
}

async function findRevisionUpload(supabase: SupabaseClient, productId: string, prefix: string) {
  const open = await getOpenRevision(productId);
  if (!open.ok || open.data?.status !== "draft") return null;
  const image = open.data.changes.images?.find((row) => row.storage_key.startsWith(prefix));
  return image ? savedRevisionImage(supabase, image, true) : null;
}

async function savedRevisionImage(
  supabase: SupabaseClient,
  row: RevisionImage,
  refreshRequired = false,
): Promise<ImageUploadOutcome> {
  const [image] = await toRevisionImageViews(supabase, [row]);
  // Başka değişiklikler araya girmiş olabilir; eski form yeni revizyon sürümünü devralmamalı.
  return { status: 200, body: { ok: true, image, refreshRequired } };
}

type ReadUpload =
  | {
      ok: true;
      upload: ParsedImageUpload;
      uploadId: string | null;
      revisionUpdatedAt: string | null | undefined;
    }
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
  const uploadId = formData.get(IMAGE_UPLOAD_FIELDS.uploadId);
  if (uploadId !== null && !isUuid(uploadId)) {
    return { ok: false, outcome: failure(400, MESSAGES.invalidForm) };
  }
  return {
    ok: true,
    upload: parsed.data,
    uploadId,
    revisionUpdatedAt: parseRevisionVersionField(formData),
  };
}

/** Veritabanı hata kodu → kullanıcı mesajı (eşzamanlı ikinci yükleme bu kısıtlara takılır). */
function insertFailure(
  code: string | undefined,
  kind: ParsedImageUpload["kind"],
): ImageUploadOutcome {
  switch (code) {
    case "23505": // product_images_one_cover_idx / one_logo_idx: üründe tek kapak, tek logo
      return failure(409, kind === "logo" ? IMAGE_MESSAGES.logoExists : IMAGE_MESSAGES.coverExists);
    case "23514": // product_images_limits tetikleyicisi: galeri en fazla 8
      return kind === "gallery"
        ? failure(409, IMAGE_MESSAGES.galleryFull)
        : failure(500, MESSAGES.failed);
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
