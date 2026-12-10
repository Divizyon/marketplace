import { GALLERY_LIMITS } from "./image-rules";
import type { CropArea, ImageKind } from "./image-types";
import { isUuid } from "./team-schemas";

/**
 * Yükleme isteğinin FormData alanları. İstemci (`upload-client.ts`) ve sunucu aynı adları kullanır.
 * Ürün kimliği adresten gelir (`/products/[id]/images`), formdan alınmaz.
 */
export const IMAGE_UPLOAD_FIELDS = {
  uploadId: "upload_id",
  kind: "kind",
  file: "file",
  cropX: "crop_x",
  cropY: "crop_y",
  cropWidth: "crop_width",
  cropHeight: "crop_height",
  /** Yalnızca yayındaki üründe (T-008): istemcinin bildiği taslak revizyon sürümü; boş = yok. */
  revisionUpdatedAt: "revision_updated_at",
} as const;

export type ParsedImageUpload = { kind: ImageKind; file: File; crop: CropArea | null };

export type ParseImageUploadResult =
  { ok: true; data: ParsedImageUpload } | { ok: false; error: string };

const MESSAGES = {
  invalidKind: "Görsel türü geçersiz. Sayfayı yenileyip tekrar deneyin.",
  missingFile: "Yüklenecek dosya bulunamadı.",
  invalidCrop: "Kapak için seçilen alan geçersiz. Alanı yeniden seçin.",
} as const;

/**
 * İsteğin biçimini doğrular (çalışma anı doğrulama; ekran atlansa da geçersiz istek işlenmez).
 * Kapakta kırpma alanı zorunludur; galeride gönderilse de yok sayılır (galeri kırpılmaz).
 * Alanın kurallara (16:9, en az 1280×720, görselin içinde) uyması görsel açıldıktan sonra
 * `checkCoverCrop` ile denetlenir: görselin boyutu burada bilinmez.
 */
export function parseImageUpload(formData: FormData): ParseImageUploadResult {
  const kind = formData.get(IMAGE_UPLOAD_FIELDS.kind);
  if (kind !== "cover" && kind !== "gallery") return { ok: false, error: MESSAGES.invalidKind };

  const file = formData.get(IMAGE_UPLOAD_FIELDS.file);
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: MESSAGES.missingFile };

  if (kind === "gallery") return { ok: true, data: { kind, file, crop: null } };

  const crop = readCrop(formData);
  if (!crop) return { ok: false, error: MESSAGES.invalidCrop };
  return { ok: true, data: { kind, file, crop } };
}

function readCrop(formData: FormData): CropArea | null {
  const x = readNonNegativeInt(formData, IMAGE_UPLOAD_FIELDS.cropX);
  const y = readNonNegativeInt(formData, IMAGE_UPLOAD_FIELDS.cropY);
  const width = readNonNegativeInt(formData, IMAGE_UPLOAD_FIELDS.cropWidth);
  const height = readNonNegativeInt(formData, IMAGE_UPLOAD_FIELDS.cropHeight);
  if (x === null || y === null || width === null || height === null) return null;
  if (width === 0 || height === 0) return null;
  return { x, y, width, height };
}

/** Yalnızca rakamlardan oluşan, makul büyüklükte bir tam sayı; aksi halde `null`. */
function readNonNegativeInt(formData: FormData, name: string): number | null {
  const value = formData.get(name);
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return null;
  return Number(value);
}

/**
 * Galeri sırası isteği (T-008 · AC-1.2.1-05): görsel kimliklerinin dizisi, yeni sırayla.
 * 1–8 eleman, her biri uuid, tekrarsız. Geçersizse `null`. Mevcut galeriyle aynı küme olduğunu
 * veritabanı fonksiyonu (`reorder_product_images`) kilit altında denetler.
 */
export function parseGalleryOrder(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > GALLERY_LIMITS.max) return null;
  if (!value.every(isUuid)) return null;
  if (new Set(value).size !== value.length) return null;
  return [...value];
}

/**
 * Yayındaki üründe yüklemenin revizyon sürümü (T-008). Alan yoksa ya da boşsa `null` (açık revizyon
 * yok); doluysa geçerli bir zaman olmalı, değilse `undefined` (geçersiz istek).
 */
export function parseRevisionVersionField(formData: FormData): string | null | undefined {
  const value = formData.get(IMAGE_UPLOAD_FIELDS.revisionUpdatedAt);
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 64) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || Number.isNaN(Date.parse(value))) return undefined;
  return value;
}

/** İstemci tarafı: kırpma alanını FormData'ya yazar (tam piksele yuvarlanmış olarak). */
export function appendCrop(formData: FormData, crop: CropArea): void {
  formData.append(IMAGE_UPLOAD_FIELDS.cropX, String(Math.round(crop.x)));
  formData.append(IMAGE_UPLOAD_FIELDS.cropY, String(Math.round(crop.y)));
  formData.append(IMAGE_UPLOAD_FIELDS.cropWidth, String(Math.round(crop.width)));
  formData.append(IMAGE_UPLOAD_FIELDS.cropHeight, String(Math.round(crop.height)));
}
