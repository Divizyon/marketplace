import { afterEach, describe, expect, it, vi } from "vitest";
import { IMAGE_MESSAGES } from "./image-rules";
import { readResponse, UPLOAD_MESSAGES, uploadImage } from "./upload-client";

const ID = "00000000-0000-4000-8000-000000000001";

/** XHR taklidi: gönderilen gövdeyi saklar, ilerleme ve yanıtı testten tetikletir. */
class FakeXhr {
  static last: FakeXhr;
  upload: {
    onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null;
  } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  method = "";
  url = "";
  body: FormData | null = null;
  status = 0;
  responseText = "";
  responseURL = "";
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader() {}
  send(body: FormData) {
    this.body = body;
  }
  abort() {
    this.onabort?.();
  }
}

afterEach(() => vi.unstubAllGlobals());

describe("uploadImage (B-14)", () => {
  it("revizyon sürümü yalnızca verilince gönderilir; null boş alan olur (T-008)", () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const base = {
      productId: ID,
      kind: "gallery" as const,
      file: new File(["x"], "a.png"),
      crop: null,
      onProgress: () => {},
    };

    uploadImage(base);
    expect(FakeXhr.last.body?.has("revision_updated_at")).toBe(false);

    uploadImage({ ...base, revisionUpdatedAt: null });
    expect(FakeXhr.last.body?.get("revision_updated_at")).toBe("");

    uploadImage({ ...base, revisionUpdatedAt: "2026-12-09T10:00:00+00:00" });
    expect(FakeXhr.last.body?.get("revision_updated_at")).toBe("2026-12-09T10:00:00+00:00");
  });

  it("tek dosyayı FormData ile route handler'a gönderir, ilerlemeyi bildirir", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const onProgress = vi.fn();
    const file = new File(["x"], "kapak.png", { type: "image/png" });
    const { promise } = uploadImage({
      productId: ID,
      kind: "cover",
      file,
      crop: { x: 1, y: 2, width: 1280, height: 720 },
      onProgress,
    });
    const xhr = FakeXhr.last;
    expect([xhr.method, xhr.url]).toEqual(["POST", `/products/${ID}/images`]);
    expect(xhr.body?.get("kind")).toBe("cover");
    expect(xhr.body?.get("file")).toBeInstanceOf(File);
    expect(xhr.body?.get("crop_width")).toBe("1280");

    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
    expect(onProgress).toHaveBeenCalledWith(0.5);

    xhr.status = 201;
    xhr.responseText = JSON.stringify({
      ok: true,
      image: { id: "i", kind: "cover", position: 0, url: null },
    });
    xhr.onload?.();
    await expect(promise).resolves.toMatchObject({ ok: true });
  });

  it("galeride kırpma alanı göndermez; ağ hatasını mesaja çevirir", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const { promise } = uploadImage({
      productId: ID,
      kind: "gallery",
      file: new File(["x"], "g.png"),
      crop: { x: 0, y: 0, width: 1, height: 1 },
      onProgress: () => {},
    });
    expect(FakeXhr.last.body?.get("crop_x")).toBeNull();
    FakeXhr.last.onerror?.();
    await expect(promise).resolves.toEqual({ ok: false, error: UPLOAD_MESSAGES.network });
  });
});

describe("uploadImage · bağlantı kopması (T-007 · TS-F1.2-012)", () => {
  const request = () => ({
    productId: ID,
    kind: "gallery" as const,
    file: new File(["x"], "g.jpg"),
    crop: null,
    onProgress: () => {},
    stallMs: 1_000,
  });

  afterEach(() => vi.useRealTimers());

  it("yükleme sürerken çevrimdışı olunca isteği keser ve bağlantı hatası döndürür", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const { promise } = uploadImage(request());
    const abort = vi.spyOn(FakeXhr.last, "abort");

    window.dispatchEvent(new Event("offline"));

    expect(abort).toHaveBeenCalledOnce();
    await expect(promise).resolves.toEqual({ ok: false, error: UPLOAD_MESSAGES.network });
  });

  it("süre boyunca ilerleme ya da yanıt gelmezse bağlantı hatası döndürür", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const { promise } = uploadImage(request());
    const xhr = FakeXhr.last;

    vi.advanceTimersByTime(900);
    // İlerleme geldikçe süre baştan başlar.
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 10 });
    vi.advanceTimersByTime(900);
    let done = false;
    void promise.then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);

    vi.advanceTimersByTime(200);
    await expect(promise).resolves.toEqual({ ok: false, error: UPLOAD_MESSAGES.network });
  });

  it("kullanıcı iptali bağlantı hatası sayılmaz; bitince dinleyiciler kaldırılır", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const removeListener = vi.spyOn(window, "removeEventListener");
    const handle = uploadImage(request());

    handle.abort();

    await expect(handle.promise).resolves.toEqual({ ok: false, error: UPLOAD_MESSAGES.aborted });
    expect(removeListener).toHaveBeenCalledWith("offline", expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
    removeListener.mockRestore();
  });

  it("başarılı yanıttan sonra gelen çevrimdışı olayı sonucu değiştirmez", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const { promise } = uploadImage(request());
    const xhr = FakeXhr.last;
    xhr.status = 201;
    xhr.responseText = JSON.stringify({
      ok: true,
      image: { id: "i", kind: "gallery", position: 1, url: null },
    });
    xhr.onload?.();
    window.dispatchEvent(new Event("offline"));

    await expect(promise).resolves.toMatchObject({ ok: true });
  });
});

describe("readResponse", () => {
  const xhr = (status: number, responseText: string, responseURL = "http://localhost/x") => ({
    status,
    responseText,
    responseURL,
  });

  it("sunucunun Türkçe hata mesajını olduğu gibi gösterir", () => {
    expect(
      readResponse(xhr(409, JSON.stringify({ ok: false, error: "Kapak zaten var." }))),
    ).toEqual({
      ok: false,
      error: "Kapak zaten var.",
    });
  });

  it("JSON olmayan 413'ü (Vercel gövde sınırı) boyut mesajına çevirir", () => {
    expect(readResponse(xhr(413, "Request Entity Too Large"))).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.tooLarge,
    });
  });

  it("oturum yönlendirmesini (/login HTML) oturum mesajına çevirir", () => {
    expect(readResponse(xhr(200, "<html>", "http://localhost/login?next=%2Fproducts"))).toEqual({
      ok: false,
      error: UPLOAD_MESSAGES.unauthenticated,
    });
  });

  it("biçimi bozuk yanıtı genel mesaja çevirir", () => {
    expect(readResponse(xhr(500, JSON.stringify({ ok: true })))).toEqual({
      ok: false,
      error: UPLOAD_MESSAGES.unexpected,
    });
  });
});
