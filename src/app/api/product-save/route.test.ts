import { beforeEach, describe, expect, it, vi } from "vitest";

const { jar, count } = vi.hoisted(() => ({
  jar: { has: vi.fn(), set: vi.fn() },
  count: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("@/features/showcase/save-count", () => ({ countProductSave: count }));

import { POST } from "./route";

const post = (body: string) => POST(new Request("http://localhost", { method: "POST", body }));

beforeEach(() => {
  vi.resetAllMocks();
  jar.has.mockReturnValue(false);
  count.mockResolvedValue(true);
});

describe("POST /api/product-save (T-163)", () => {
  it("geçerli ürünü sayar ve günlük çerezi yazar", async () => {
    expect((await post('{"slug":"ornek-urun"}')).status).toBe(204);
    expect(count).toHaveBeenCalledWith("ornek-urun");
    expect(jar.set).toHaveBeenCalledWith("ps-ornek-urun", "1", expect.anything());
  });

  it("aynı tarayıcıdan aynı gün ikinci kez saymaz", async () => {
    jar.has.mockReturnValue(true);
    await post('{"slug":"ornek-urun"}');
    expect(count).not.toHaveBeenCalled();
  });

  it("sayılmayan istek çerez yazmaz", async () => {
    count.mockResolvedValue(false);
    await post('{"slug":"ornek-urun"}');
    expect(jar.set).not.toHaveBeenCalled();
  });

  it.each(["", "null", "{}", '{"slug":5}', '{"slug":"Ö rnek"}'])(
    "geçersiz gövde sayılmaz: %s",
    async (body) => {
      expect((await post(body)).status).toBe(204);
      expect(count).not.toHaveBeenCalled();
    },
  );
});
