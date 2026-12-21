// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri taklit edilir; veritabanına ve Storage'a gidilmez, veriler sentetiktir.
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

type Row = { id?: string; kind: string; position: number; storage_key?: string };
let productResult: { data: { status: string } | null; error: unknown };
let imagesResult: { data: Row[] | null; error: unknown };
let insertResult: { data: unknown; error: { code?: string; message: string } | null };
let uploadResult: { data: unknown; error: { status?: number; message: string } | null };
let replayRow: Row | null;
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
              eq: () => ({ eq: () => ({ maybeSingle: async () => productResult }) }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () =>
              Object.assign(Promise.resolve(imagesResult), {
                eq: () => ({ maybeSingle: async () => ({ data: replayRow, error: null }) }),
              }),
          }),
          insert: (row: unknown) => {
            insert(row);
            return { select: () => ({ single: async () => insertResult }) };
          },
        };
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
const { SIGNED_URL_TTL_SECONDS } = await import("@/shared/product-images/signed-urls");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const KEY_PATTERN = new RegExp(
  `^${PRODUCT_ID}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp)$`,
);

function request(fields: Record<string, string>, file = new File(["veri"], "a.png")) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  body.append("file", file);
  return new Request(`http://localhost/products/${PRODUCT_ID}/images`, { method: "POST", body });
}

const GALLERY = { kind: "gallery" };
const COVER = { kind: "cover", crop_x: "0", crop_y: "0", crop_width: "1280", crop_height: "720" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getSessionUser.mockResolvedValue({ id: "user-1" });
  requireProductMember.mockResolvedValue(undefined);
  productResult = { data: { status: "draft" }, error: null };
  imagesResult = { data: [], error: null };
  uploadResult = { data: { path: "x" }, error: null };
  replayRow = null;
  insertResult = {
    data: { id: "img-1", kind: "gallery", position: 1, storage_key: "k" },
    error: null,
  };
  processImage.mockResolvedValue({
    ok: true,
    data: {
      buffer: Buffer.from("islenmis"),
      format: "png",
      extension: "png",
      contentType: "image/png",
      width: 10,
      height: 10,
    },
  });
});

describe("uploadProductImage · yetki ve durum", () => {
  it("oturum yoksa 401 döner, üyelik sorulmaz", async () => {
    getSessionUser.mockResolvedValue(null);
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(out.status).toBe(401);
    expect(requireProductMember).not.toHaveBeenCalled();
  });

  it("ürün ekibinde olmayana 403 döner (lib/auth · requireProductMember)", async () => {
    requireProductMember.mockRejectedValue(new Error("Bu ürünün ekibinde değilsiniz."));
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(out.status).toBe(403);
    expect(upload).not.toHaveBeenCalled();
  });

  it("geçersiz id ve bulunamayan ürün 404'tür", async () => {
    expect((await uploadProductImage("../x", request(GALLERY))).status).toBe(404);
    productResult = { data: null, error: null };
    expect((await uploadProductImage(PRODUCT_ID, request(GALLERY))).status).toBe(404);
  });

  // Yayındaki ürün revizyon yoluna gider: image-upload.revision.test.ts (T-008).
  it.each(["pending_review", "archived"])(
    "%s üründe yüklemeyi sunucuda reddeder (409)",
    async (status) => {
      productResult = { data: { status }, error: null };
      const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
      expect(out.status).toBe(409);
      expect(processImage).not.toHaveBeenCalled();
      expect(upload).not.toHaveBeenCalled();
    },
  );

  it("Yayından Kaldırıldı üründe yükler", async () => {
    productResult = { data: { status: "unpublished" }, error: null };
    expect((await uploadProductImage(PRODUCT_ID, request(GALLERY))).status).toBe(201);
  });
});

describe("uploadProductImage · sınırlar", () => {
  it("kapak varken ikinci kapağı dosyayı işlemeden reddeder", async () => {
    imagesResult = { data: [{ kind: "cover", position: 0 }], error: null };
    const out = await uploadProductImage(PRODUCT_ID, request(COVER));
    expect(out.status).toBe(409);
    expect(out.body).toMatchObject({ ok: false, error: expect.stringContaining("kapak") });
    expect(processImage).not.toHaveBeenCalled();
  });

  it("galeride 8 görsel varken reddeder", async () => {
    imagesResult = {
      data: Array.from({ length: 8 }, (_, i) => ({ kind: "gallery", position: i + 1 })),
      error: null,
    };
    expect((await uploadProductImage(PRODUCT_ID, request(GALLERY))).status).toBe(409);
  });

  it("Content-Length sınırı aşıyorsa gövdeyi okumadan 413 döner", async () => {
    const req = new Request(`http://localhost/products/${PRODUCT_ID}/images`, {
      method: "POST",
      headers: { "content-length": String(10 * 1024 * 1024) },
      body: "x",
    });
    expect((await uploadProductImage(PRODUCT_ID, req)).status).toBe(413);
  });

  it("işleme hatasını 422 ve mesajla döner, Storage'a yazmaz", async () => {
    processImage.mockResolvedValue({
      ok: false,
      error: "Kapak görseli en az 1280×720 piksel olmalı.",
    });
    const out = await uploadProductImage(PRODUCT_ID, request(COVER));
    expect(out).toEqual({
      status: 422,
      body: { ok: false, error: "Kapak görseli en az 1280×720 piksel olmalı." },
    });
    expect(upload).not.toHaveBeenCalled();
  });

  it("kapakta kırpma alanını işleme fonksiyonuna iletir", async () => {
    await uploadProductImage(PRODUCT_ID, request(COVER));
    expect(processImage).toHaveBeenCalledWith(expect.any(Buffer), "cover", {
      x: 0,
      y: 0,
      width: 1280,
      height: 720,
    });
  });
});

describe("uploadProductImage · kayıt", () => {
  it("kapak ve 8 galeri görseli varken ayrı bir logo kaydeder", async () => {
    imagesResult = {
      data: [
        { kind: "cover", position: 0 },
        ...Array.from({ length: 8 }, (_, index) => ({ kind: "gallery", position: index + 1 })),
      ],
      error: null,
    };
    insertResult = {
      data: { id: "logo-1", kind: "logo", position: 0, storage_key: "logo-key" },
      error: null,
    };
    const logo = { ...COVER, kind: "logo", crop_width: "256", crop_height: "256" };

    expect(await uploadProductImage(PRODUCT_ID, request(logo))).toMatchObject({
      status: 201,
      body: { ok: true, image: { kind: "logo", position: 0, url: "https://imza.test/logo-key" } },
    });
    expect(insert).toHaveBeenCalledExactlyOnceWith({
      product_id: PRODUCT_ID,
      kind: "logo",
      position: 0,
      storage_key: expect.stringMatching(KEY_PATTERN),
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("kaydedilmiş kapak yanıtı kaybolunca aynı kaydı döndürür", async () => {
    const fields = { ...COVER, upload_id: "00000000-0000-4000-8000-000000000002" };
    const first = await uploadProductImage(PRODUCT_ID, request(fields));
    expect(first.status).toBe(201);
    const recorded = insert.mock.calls[0][0] as Row;
    expect(recorded.id).toMatch(/^[0-9a-f-]{36}$/);
    imagesResult = { data: [recorded], error: null };

    const retry = await uploadProductImage(PRODUCT_ID, request(fields));
    expect(retry).toMatchObject({ status: 200, body: { ok: true, image: { id: recorded.id } } });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("eşzamanlı tekrar aynı kaydı döndürüp denemenin sahipsiz dosyasını siler", async () => {
    const fields = { ...GALLERY, upload_id: "00000000-0000-4000-8000-000000000002" };
    await uploadProductImage(PRODUCT_ID, request(fields));
    replayRow = insert.mock.calls[0][0] as Row;
    insertResult = { data: null, error: { code: "23505", message: "duplicate id" } };
    const retry = await uploadProductImage(PRODUCT_ID, request(fields));
    expect(retry).toMatchObject({ status: 200, body: { image: { id: replayRow.id } } });
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[1][0]]);
    expect(upload.mock.calls[1][0]).not.toBe(replayRow.storage_key);
  });

  it("ürün klasörüne yeni uuid ile, upsert olmadan yazar ve satırı ekler (201)", async () => {
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(out.status).toBe(201);
    const [key, , options] = upload.mock.calls[0];
    expect(key).toMatch(KEY_PATTERN);
    expect(options).toMatchObject({ contentType: "image/png", upsert: false });
    expect(insert).toHaveBeenCalledWith({
      product_id: PRODUCT_ID,
      kind: "gallery",
      position: 1,
      storage_key: key,
    });
    expect(out.body).toEqual({
      ok: true,
      image: { id: "img-1", kind: "gallery", position: 1, url: "https://imza.test/k" },
    });
  });

  it("önbellek süresini imzalı URL ömrüyle sınırlar (ADR v8 §4.3; Storage varsayılanı 3600 sn)", async () => {
    await uploadProductImage(PRODUCT_ID, request(GALLERY));
    const [, , options] = upload.mock.calls[0];
    expect(options.cacheControl).toBe(String(SIGNED_URL_TTL_SECONDS));
    expect(Number(options.cacheControl)).toBeLessThanOrEqual(SIGNED_URL_TTL_SECONDS);
    expect(options.cacheControl).toBe("300");
  });

  it("galeri sırası mevcut en büyük + 1; kapak 0", async () => {
    imagesResult = {
      data: [
        { kind: "cover", position: 0 },
        { kind: "gallery", position: 1 },
        { kind: "gallery", position: 4 },
      ],
      error: null,
    };
    await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(insert).toHaveBeenLastCalledWith(expect.objectContaining({ position: 5 }));

    imagesResult = { data: [{ kind: "gallery", position: 1 }], error: null };
    await uploadProductImage(PRODUCT_ID, request(COVER));
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "cover", position: 0 }),
    );
  });

  it("satır eklenemezse yüklenen dosyayı siler; eşzamanlı ikinci kapak 409 olur", async () => {
    insertResult = { data: null, error: { code: "23505", message: "duplicate" } };
    const out = await uploadProductImage(PRODUCT_ID, request(COVER));
    expect(out.status).toBe(409);
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);
  });

  it("galeri tetikleyicisi (23514) 409, beklenmeyen hata 500 döner", async () => {
    insertResult = { data: null, error: { code: "23514", message: "limit" } };
    expect((await uploadProductImage(PRODUCT_ID, request(GALLERY))).status).toBe(409);
    const logo = { ...COVER, kind: "logo", crop_width: "256", crop_height: "256" };
    expect((await uploadProductImage(PRODUCT_ID, request(logo))).status).toBe(500);
    insertResult = { data: null, error: { code: "XX000", message: "?" } };
    expect((await uploadProductImage(PRODUCT_ID, request(GALLERY))).status).toBe(500);
    expect(remove).toHaveBeenCalledTimes(3);
  });

  it("Storage kuralı reddederse (ör. onay bekleyen revizyon) 403 döner, satır eklenmez", async () => {
    uploadResult = { data: null, error: { status: 403, message: "new row violates rls" } };
    const out = await uploadProductImage(PRODUCT_ID, request(GALLERY));
    expect(out.status).toBe(403);
    expect(insert).not.toHaveBeenCalled();
  });
});
