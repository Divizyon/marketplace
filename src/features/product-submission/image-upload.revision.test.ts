// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RevisionImage } from "@/shared/revision/revision-fields";

// Yayındaki üründe yükleme (T-008 · AC-1.2.1-07). Sunucu modülleri taklit edilir; veriler sentetiktir.
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

const getSessionUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSessionUser: () => getSessionUser() }));

const requireProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProductMember: (id: string) => requireProductMember(id),
}));

const processImage = vi.fn();
vi.mock("./image-processing", () => ({
  processImage: (...a: unknown[]) => processImage(...a),
}));

const loadRevisionImageContext = vi.fn();
const saveRevisionImageList = vi.fn();
const getOpenRevision = vi.fn();
vi.mock("./revision-queries", () => ({
  getOpenRevision: (...a: unknown[]) => getOpenRevision(...a),
}));
vi.mock("./revision-image-save", () => ({
  loadRevisionImageContext: (...a: unknown[]) => loadRevisionImageContext(...a),
  saveRevisionImageList: (...a: unknown[]) => saveRevisionImageList(...a),
}));

let uploadResult: { data: unknown; error: { status?: number; message: string } | null };
const insert = vi.fn();
const upload = vi.fn();
const remove = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      from: (table: string) => {
        if (table === "products") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { status: "published" }, error: null }),
                }),
              }),
            }),
          };
        }
        return { insert: (row: unknown) => insert(row) };
      },
    }),
    storage: {
      from: () => ({
        upload: async (...a: unknown[]) => {
          upload(...a);
          return uploadResult;
        },
        remove: async (keys: string[]) => {
          remove(keys);
          return { data: [], error: null };
        },
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((path) => ({
            path,
            signedUrl: `https://imza.test/${path}`,
            error: null,
          })),
          error: null,
        }),
      }),
    },
  }),
}));

const { uploadProductImage } = await import("./image-upload");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const V1 = "2026-12-09T10:00:00.000000+00:00";
const V2 = "2026-12-09T10:01:00.000000+00:00";
const key = (n: number) =>
  `${PRODUCT_ID}/00000000-0000-4000-8000-${String(n).padStart(12, "0")}.webp`;
const COVER_IMG: RevisionImage = { storage_key: key(1), kind: "cover", position: 0 };
const SHOT = (n: number, position: number): RevisionImage => ({
  storage_key: key(n),
  kind: "gallery",
  position,
});

function request(fields: Record<string, string>) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  body.append("file", new File(["veri"], "a.png"));
  return new Request(`http://localhost/products/${PRODUCT_ID}/images`, { method: "POST", body });
}

const GALLERY = { kind: "gallery", revision_updated_at: V1 };

function context(images: RevisionImage[]) {
  return {
    ok: true,
    data: { published: { id: PRODUCT_ID, values: { images } }, draft: null, images },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getSessionUser.mockResolvedValue({ id: "user-1" });
  requireProductMember.mockResolvedValue(undefined);
  uploadResult = { data: { path: "x" }, error: null };
  loadRevisionImageContext.mockResolvedValue(context([COVER_IMG, SHOT(2, 1), SHOT(3, 2)]));
  saveRevisionImageList.mockResolvedValue({
    ok: true,
    revision: { id: "rev-1", updated_at: V2, hasChanges: true },
  });
  processImage.mockResolvedValue({
    ok: true,
    data: {
      buffer: Buffer.from("islenmis"),
      format: "webp",
      extension: "webp",
      contentType: "image/webp",
      width: 10,
      height: 10,
    },
  });
});

describe("uploadProductImage · yayındaki ürün (revizyon)", () => {
  it("kayıtlı yüklemeyi döndürür ve eski forma yeni revizyon sürümünü vermez", async () => {
    const fields = { ...GALLERY, upload_id: "00000000-0000-4000-8000-000000000002" };
    await uploadProductImage(PRODUCT_ID, request(fields));
    const images = saveRevisionImageList.mock.calls[0][2] as RevisionImage[];
    loadRevisionImageContext.mockResolvedValue({ ok: false, status: 409, error: "Eski sürüm" });
    getOpenRevision.mockResolvedValue({ ok: true, data: { status: "draft", changes: { images } } });

    const retry = await uploadProductImage(PRODUCT_ID, request(fields));
    expect(retry.status).toBe(200);
    expect(retry.body).toEqual({
      ok: true,
      image: expect.objectContaining({ id: images.at(-1)?.storage_key }),
      refreshRequired: true,
    });
    expect(saveRevisionImageList).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it("dosyayı yükler, product_images'a satır EKLEMEZ, önerilen listeye ekleyip revizyona kaydeder", async () => {
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));

    expect(out.status).toBe(201);
    expect(insert).not.toHaveBeenCalled();
    expect(loadRevisionImageContext).toHaveBeenCalledWith(PRODUCT_ID, V1);
    const storageKey = upload.mock.calls[0][0] as string;
    const proposed = saveRevisionImageList.mock.calls[0][2] as RevisionImage[];
    expect(proposed).toEqual([
      COVER_IMG,
      SHOT(2, 1),
      SHOT(3, 2),
      { storage_key: storageKey, kind: "gallery", position: 3 },
    ]);
    expect(out.body).toEqual({
      ok: true,
      image: {
        id: storageKey,
        kind: "gallery",
        position: 3,
        url: `https://imza.test/${storageKey}`,
      },
      revision: { id: "rev-1", updated_at: V2, hasChanges: true },
    });
  });

  it("sürüm alanı boşsa açık revizyon yok sayılır (null)", async () => {
    await uploadProductImage(PRODUCT_ID, request({ kind: "gallery", revision_updated_at: "" }));
    expect(loadRevisionImageContext).toHaveBeenCalledWith(PRODUCT_ID, null);
  });

  it("geçersiz sürüm 400'dür, dosya işlenmez", async () => {
    const out = await uploadProductImage(
      PRODUCT_ID,
      request({ kind: "gallery", revision_updated_at: "dün" }),
    );
    expect(out.status).toBe(400);
    expect(processImage).not.toHaveBeenCalled();
  });

  it("revizyon incelemede ya da sürüm eskiyse bağlamın hatası döner, dosya işlenmez", async () => {
    loadRevisionImageContext.mockResolvedValue({ ok: false, status: 409, error: "kilitli" });
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(out).toEqual({ status: 409, body: { ok: false, error: "kilitli" } });
    expect(processImage).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("önerilen listede kapak varsa yeni kapak işlenmeden 409", async () => {
    const out = await uploadProductImage(
      PRODUCT_ID,
      request({
        kind: "cover",
        crop_x: "0",
        crop_y: "0",
        crop_width: "1280",
        crop_height: "720",
        revision_updated_at: V1,
      }),
    );
    expect(out.status).toBe(409);
    expect(processImage).not.toHaveBeenCalled();
  });

  it("galeri doluysa (önerilen listede 8) 409", async () => {
    loadRevisionImageContext.mockResolvedValue(
      context([COVER_IMG, ...Array.from({ length: 8 }, (_, i) => SHOT(i + 2, i + 1))]),
    );
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(out.status).toBe(409);
    expect(upload).not.toHaveBeenCalled();
  });

  it("kayıt olmazsa (çakışma) az önce yüklenen dosya silinir, hata döner", async () => {
    saveRevisionImageList.mockResolvedValue({ ok: false, status: 409, error: "çakışma" });
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(out).toEqual({ status: 409, body: { ok: false, error: "çakışma" } });
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);
  });

  it("Storage kuralı reddederse (ör. revizyon bu arada incelemeye gitti) 403, kayıt yok", async () => {
    uploadResult = { data: null, error: { status: 403, message: "denied" } };
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(out.status).toBe(403);
    expect(saveRevisionImageList).not.toHaveBeenCalled();
  });
});
