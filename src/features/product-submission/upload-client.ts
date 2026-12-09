import { IMAGE_MESSAGES } from "./image-rules";
import { appendCrop, IMAGE_UPLOAD_FIELDS } from "./image-schemas";
import type { CropArea, ImageKind, ImageUploadResponse } from "./image-types";

/**
 * Tarayıcıdan görsel yükleme (docs/kararlar.md · B-14): XMLHttpRequest + FormData, istek başına tek
 * dosya. `fetch` yükleme ilerlemesi vermediği için XHR kullanılır (`xhr.upload.onprogress`).
 * Dosya tarayıcıda işlenmez (canvas yok); kapakta yalnızca seçilen alan gönderilir.
 */

export type UploadRequest = {
  productId: string;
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
};

export type UploadHandle = { promise: Promise<ImageUploadResponse>; abort: () => void };

export const UPLOAD_MESSAGES = {
  network: "Bağlantı hatası nedeniyle görsel yüklenemedi. Lütfen tekrar deneyin.",
  unauthenticated: "Oturumunuz sona ermiş. Lütfen yeniden giriş yapın.",
  unexpected: "Görsel şu an yüklenemedi. Lütfen tekrar deneyin.",
  aborted: "Yükleme iptal edildi.",
} as const;

export function imageUploadUrl(productId: string): string {
  return `/products/${encodeURIComponent(productId)}/images`;
}

export function uploadImage({
  productId,
  kind,
  file,
  crop,
  revisionUpdatedAt,
  onProgress,
}: UploadRequest): UploadHandle {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<ImageUploadResponse>((resolve) => {
    const formData = new FormData();
    formData.append(IMAGE_UPLOAD_FIELDS.kind, kind);
    formData.append(IMAGE_UPLOAD_FIELDS.file, file);
    if (kind === "cover" && crop) appendCrop(formData, crop);
    if (revisionUpdatedAt !== undefined) {
      formData.append(IMAGE_UPLOAD_FIELDS.revisionUpdatedAt, revisionUpdatedAt ?? "");
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => resolve(readResponse(xhr));
    xhr.onerror = () => resolve({ ok: false, error: UPLOAD_MESSAGES.network });
    xhr.ontimeout = () => resolve({ ok: false, error: UPLOAD_MESSAGES.network });
    xhr.onabort = () => resolve({ ok: false, error: UPLOAD_MESSAGES.aborted });

    xhr.open("POST", imageUploadUrl(productId));
    xhr.setRequestHeader("Accept", "application/json");
    xhr.send(formData);
  });
  return { promise, abort: () => xhr.abort() };
}

/** Yanıtı okur. JSON olmayan yanıtlar (Vercel 413, oturum yönlendirmesi) anlaşılır mesaja çevrilir. */
export function readResponse(
  xhr: Pick<XMLHttpRequest, "status" | "responseText" | "responseURL">,
): ImageUploadResponse {
  const body = parseJson(xhr.responseText);
  if (body) return body;
  if (xhr.status === 413) return { ok: false, error: IMAGE_MESSAGES.tooLarge };
  // Oturum düştüyse proxy /login'e yönlendirir; XHR yönlendirmeyi izler ve HTML döner.
  if (xhr.status === 401 || isLoginPage(xhr.responseURL)) {
    return { ok: false, error: UPLOAD_MESSAGES.unauthenticated };
  }
  return { ok: false, error: UPLOAD_MESSAGES.unexpected };
}

function isLoginPage(url: string): boolean {
  try {
    return new URL(url).pathname === "/login";
  } catch {
    return false;
  }
}

function parseJson(text: string): ImageUploadResponse | null {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null || !("ok" in value)) return null;
    const v = value as { ok: unknown; error?: unknown; image?: unknown };
    if (v.ok === true && typeof v.image === "object" && v.image !== null) {
      return value as ImageUploadResponse;
    }
    if (v.ok === false && typeof v.error === "string") return { ok: false, error: v.error };
    return null;
  } catch {
    return null;
  }
}
