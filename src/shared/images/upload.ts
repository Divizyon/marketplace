import { IMAGE_FILE_MESSAGES } from "./rules";

/**
 * Tarayıcıdan görsel yükleme (docs/kararlar.md · B-14): XMLHttpRequest + FormData, istek başına tek
 * dosya. `fetch` yükleme ilerlemesi vermediği için XHR kullanılır (`xhr.upload.onprogress`).
 * Dosya tarayıcıda işlenmez (canvas yok); kırpmada yalnızca seçilen alan gönderilir.
 * Bağlantı koparsa (çevrimdışı olayı ya da `UPLOAD_STALL_MS` boyunca ilerleme yok) istek kesilir ve
 * bağlantı hatası döner; ekran "Tekrar yükle" gösterir (T-007 · TS-F1.2-012).
 */

/**
 * Bu süre boyunca ne ilerleme ne yanıt gelirse yükleme bağlantı hatası sayılıp kesilir (T-007 ·
 * TS-F1.2-012). Bağlantı koptuğunda tarayıcı çoğu zaman `onerror` vermez, istek asılı kalır.
 */
export const UPLOAD_STALL_MS = 30_000;

export const UPLOAD_MESSAGES = {
  network: "Bağlantı hatası nedeniyle görsel yüklenemedi. Lütfen tekrar deneyin.",
  unauthenticated: "Oturumunuz sona ermiş. Lütfen yeniden giriş yapın.",
  unexpected: "Görsel şu an yüklenemedi. Lütfen tekrar deneyin.",
  aborted: "Yükleme iptal edildi.",
} as const;

export type UploadFailure = { ok: false; error: string };

type SendRequest = {
  url: string;
  form_data: FormData;
  /** 0–1 arası yükleme oranı. */
  on_progress: (fraction: number) => void;
  /** Testte kısaltılır; varsayılan `UPLOAD_STALL_MS`. */
  stall_ms?: number;
};

/** Formu gönderir. `Success`: route handler'ın `{ ok: true, image: … }` yanıtı. */
export function send_image_form<Success extends { ok: true; image: object }>({
  url,
  form_data,
  on_progress,
  stall_ms = UPLOAD_STALL_MS,
}: SendRequest): { promise: Promise<Success | UploadFailure>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<Success | UploadFailure>((resolve) => {
    // Bağlantı kopması (çevrimdışı olayı ya da takılma) da isteği `abort` ile keser; bu durumda
    // kullanıcıya "iptal edildi" değil bağlantı hatası gösterilir.
    let lost_connection = false;
    let settled = false;
    let stall_timer: ReturnType<typeof setTimeout> | undefined;
    const has_window = typeof window !== "undefined";

    const drop_connection = () => {
      lost_connection = true;
      xhr.abort();
    };
    const arm_stall_timer = () => {
      clearTimeout(stall_timer);
      stall_timer = setTimeout(drop_connection, stall_ms);
    };
    const finish = (result: Success | UploadFailure) => {
      if (settled) return;
      settled = true;
      clearTimeout(stall_timer);
      if (has_window) window.removeEventListener("offline", drop_connection);
      resolve(result);
    };

    xhr.upload.onprogress = (event) => {
      arm_stall_timer();
      if (event.lengthComputable && event.total > 0) on_progress(event.loaded / event.total);
    };
    xhr.onload = () => finish(read_image_response<Success>(xhr));
    xhr.onerror = () => finish({ ok: false, error: UPLOAD_MESSAGES.network });
    xhr.ontimeout = () => finish({ ok: false, error: UPLOAD_MESSAGES.network });
    xhr.onabort = () =>
      finish({
        ok: false,
        error: lost_connection ? UPLOAD_MESSAGES.network : UPLOAD_MESSAGES.aborted,
      });

    xhr.open("POST", url);
    xhr.setRequestHeader("Accept", "application/json");
    if (has_window) window.addEventListener("offline", drop_connection);
    arm_stall_timer();
    xhr.send(form_data);
  });
  return { promise, abort: () => xhr.abort() };
}

/** Yanıtı okur. JSON olmayan yanıtlar (Vercel 413, oturum yönlendirmesi) anlaşılır mesaja çevrilir. */
export function read_image_response<Success extends { ok: true; image: object }>(
  xhr: Pick<XMLHttpRequest, "status" | "responseText" | "responseURL">,
): Success | UploadFailure {
  const body = parse_json<Success>(xhr.responseText);
  if (body) return body;
  if (xhr.status === 413) return { ok: false, error: IMAGE_FILE_MESSAGES.tooLarge };
  // Oturum düştüyse proxy /login'e yönlendirir; XHR yönlendirmeyi izler ve HTML döner.
  if (xhr.status === 401 || is_login_page(xhr.responseURL)) {
    return { ok: false, error: UPLOAD_MESSAGES.unauthenticated };
  }
  return { ok: false, error: UPLOAD_MESSAGES.unexpected };
}

function is_login_page(url: string): boolean {
  try {
    return new URL(url).pathname === "/login";
  } catch {
    return false;
  }
}

function parse_json<Success>(text: string): Success | UploadFailure | null {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null || !("ok" in value)) return null;
    const v = value as { ok: unknown; error?: unknown; image?: unknown };
    if (v.ok === true && typeof v.image === "object" && v.image !== null) return value as Success;
    if (v.ok === false && typeof v.error === "string") return { ok: false, error: v.error };
    return null;
  } catch {
    return null;
  }
}
