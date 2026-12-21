import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getPublicProductBySlug = vi.fn();
const getPublicCoverImage = vi.fn();
vi.mock("./queries", () => ({
  getPublicProductBySlug: (...args: unknown[]) => getPublicProductBySlug(...args),
  getPublicCoverImage: (...args: unknown[]) => getPublicCoverImage(...args),
}));

const { coverImageResponse } = await import("./cover-image-response");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const found = (isArchived: boolean) => ({
  ok: true,
  data: { kind: "found", productId: PRODUCT_ID, product: { isArchived } },
});
const cover = { ok: true, data: { body: new Uint8Array([7]).buffer, contentType: "image/png" } };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("coverImageResponse", () => {
  it.each([
    ["Yayında", false],
    ["Arşivlendi", true],
  ])("%s üründe kapağın kendisini public, s-maxage=300 ile döndürür", async (_, isArchived) => {
    getPublicProductBySlug.mockResolvedValue(found(isArchived));
    getPublicCoverImage.mockResolvedValue(cover);

    const response = await coverImageResponse("ornek");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("public, s-maxage=300");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([7]));
    expect(getPublicCoverImage).toHaveBeenCalledWith(PRODUCT_ID);
  });

  it("vitrinde açılmayan ürün (yayından kaldırılmış, taslak, silinmiş) 404 alır, kapak okunmaz", async () => {
    getPublicProductBySlug.mockResolvedValue({ ok: true, data: { kind: "not_found" } });

    const response = await coverImageResponse("kaldirilmis");

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(getPublicCoverImage).not.toHaveBeenCalled();
  });

  it("kapağı olmayan ürün 404 alır", async () => {
    getPublicProductBySlug.mockResolvedValue(found(false));
    getPublicCoverImage.mockResolvedValue({ ok: true, data: null });

    expect((await coverImageResponse("ornek")).status).toBe(404);
  });

  it("okuma hatalarında 503 ve no-store döner", async () => {
    getPublicProductBySlug.mockResolvedValueOnce({ ok: false, error: "x" });
    const first = await coverImageResponse("ornek");
    expect(first.status).toBe(503);
    expect(first.headers.get("cache-control")).toBe("no-store");

    getPublicProductBySlug.mockResolvedValueOnce(found(false));
    getPublicCoverImage.mockResolvedValueOnce({ ok: false, error: "x" });
    expect((await coverImageResponse("ornek")).status).toBe(503);
  });
});
