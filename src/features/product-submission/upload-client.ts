import { read_image_response, send_image_form } from "@/shared/images/upload";
import { appendCrop, IMAGE_UPLOAD_FIELDS } from "./image-schemas";
import type { CropArea, ImageKind, ImageUploadResponse } from "./image-types";

export { UPLOAD_MESSAGES, UPLOAD_STALL_MS } from "@/shared/images/upload";

/** Ürün görselinin yüklenmesi (docs/kararlar.md · B-14). Gönderim `shared/images/upload.ts`'tedir. */
export type UploadRequest = {
  productId: string;
  uploadId?: string;
  kind: ImageKind;
  file: File;
  crop: CropArea | null;
  /**
   * Yalnızca yayındaki üründe (T-008): bilinen taslak revizyon sürümü, `null` = açık revizyon yok.
   * Verilmezse alan gönderilmez (Taslak ve Yayından Kaldırıldı).
   */
  revisionUpdatedAt?: string | null;
  /** 0–1 arası yükleme oranı. */
  onProgress: (fraction: number) => void;
  /** Testte kısaltılır; varsayılan `UPLOAD_STALL_MS`. */
  stallMs?: number;
};

type UploadSuccess = Extract<ImageUploadResponse, { ok: true }>;

export type UploadHandle = { promise: Promise<ImageUploadResponse>; abort: () => void };

export function imageUploadUrl(productId: string): string {
  return `/products/${encodeURIComponent(productId)}/images`;
}

export function uploadImage({
  productId,
  uploadId,
  kind,
  file,
  crop,
  revisionUpdatedAt,
  onProgress,
  stallMs,
}: UploadRequest): UploadHandle {
  const form_data = new FormData();
  if (uploadId) form_data.append(IMAGE_UPLOAD_FIELDS.uploadId, uploadId);
  form_data.append(IMAGE_UPLOAD_FIELDS.kind, kind);
  form_data.append(IMAGE_UPLOAD_FIELDS.file, file);
  if (kind !== "gallery" && crop) appendCrop(form_data, crop);
  if (revisionUpdatedAt !== undefined) {
    form_data.append(IMAGE_UPLOAD_FIELDS.revisionUpdatedAt, revisionUpdatedAt ?? "");
  }
  return send_image_form<UploadSuccess>({
    url: imageUploadUrl(productId),
    form_data,
    on_progress: onProgress,
    stall_ms: stallMs,
  });
}

/** Yanıtı okur; JSON olmayan yanıtlar anlaşılır mesaja çevrilir. */
export function readResponse(
  xhr: Pick<XMLHttpRequest, "status" | "responseText" | "responseURL">,
): ImageUploadResponse {
  return read_image_response<UploadSuccess>(xhr);
}
