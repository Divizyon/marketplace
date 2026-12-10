import { IMAGE_MESSAGES } from "./image-rules";
import { appendCrop, IMAGE_UPLOAD_FIELDS } from "./image-schemas";
import type { CropArea, ImageKind, ImageUploadResponse } from "./image-types";

/**
 * Tarayıcıdan görsel yükleme (docs/kararlar.md · B-14): XMLHttpRequest + FormData, istek başına tek
 * dosya. `fetch` yükleme ilerlemesi vermediği için XHR kullanılır (`xhr.upload.onprogress`).
 * Dosya tarayıcıda işlenmez (canvas yok); kapakta yalnızca seçilen alan gönderilir.
 * Bağlantı koparsa (çevrimdışı olayı ya da `UPLOAD_STALL_MS` boyunca ilerleme yok) istek kesilir ve
 * bağlantı hatası döner; ekran "Tekrar yükle" gösterir (T-007 · TS-F1.2-012).
 */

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

/**
 * Bu süre boyunca ne ilerleme ne yanıt gelirse yükleme bağlantı hatası sayılıp kesilir (T-007 ·
 * TS-F1.2-012). Bağlantı koptuğunda tarayıcı çoğu zaman `onerror` vermez, istek asılı kalır.
 */
export const UPLOAD_STALL_MS = 30_000;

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
  uploadId,
  kind,
  file,
  crop,
  revisionUpdatedAt,
  onProgress,
  stallMs = UPLOAD_STALL_MS,
}: UploadRequest): UploadHandle {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<ImageUploadResponse>((resolve) => {
    // Bağlantı kopması (çevrimdışı olayı ya da takılma) da isteği `abort` ile keser; bu durumda
    // kullanıcıya "iptal edildi" değil bağlantı hatası gösterilir.
    let lostConnection = false;
    let settled = false;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const hasWindow = typeof window !== "undefined";

    const dropConnection = () => {
      lostConnection = true;
      xhr.abort();
    };
    const armStallTimer = () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(dropConnection, stallMs);
    };
    const finish = (result: ImageUploadResponse) => {
      if (settled) return;
      settled = true;
      clearTimeout(stallTimer);
      if (hasWindow) window.removeEventListener("offline", dropConnection);
      resolve(result);
    };

    const formData = new FormData();
    if (uploadId) formData.append(IMAGE_UPLOAD_FIELDS.uploadId, uploadId);
    formData.append(IMAGE_UPLOAD_FIELDS.kind, kind);
    formData.append(IMAGE_UPLOAD_FIELDS.file, file);
    if (kind === "cover" && crop) appendCrop(formData, crop);
    if (revisionUpdatedAt !== undefined) {
      formData.append(IMAGE_UPLOAD_FIELDS.revisionUpdatedAt, revisionUpdatedAt ?? "");
    }

    xhr.upload.onprogress = (event) => {
      armStallTimer();
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => finish(readResponse(xhr));
    xhr.onerror = () => finish({ ok: false, error: UPLOAD_MESSAGES.network });
    xhr.ontimeout = () => finish({ ok: false, error: UPLOAD_MESSAGES.network });
    xhr.onabort = () =>
      finish({
        ok: false,
        error: lostConnection ? UPLOAD_MESSAGES.network : UPLOAD_MESSAGES.aborted,
      });

    xhr.open("POST", imageUploadUrl(productId));
    xhr.setRequestHeader("Accept", "application/json");
    if (hasWindow) window.addEventListener("offline", dropConnection);
    armStallTimer();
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
