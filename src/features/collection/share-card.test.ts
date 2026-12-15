// @vitest-environment node
import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";

const shared = vi.hoisted(() => ({
  get_shared_collection: vi.fn(),
  list_shared_products: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./shared-collection", () => shared);

import { share_card_response } from "./share-card";

beforeEach(() => {
  shared.get_shared_collection
    .mockReset()
    .mockResolvedValue(ok({ id: "k", slug: "s", title: "Şehir İçin Çözümler", description: null }));
  shared.list_shared_products.mockReset().mockResolvedValue(ok({ total: 4, products: [] }));
});

it("1200×630 PNG üretir, saklanmaz", async () => {
  const response = await share_card_response("s");
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await sharp(await response.arrayBuffer()).metadata()).toMatchObject({
    format: "png",
    width: 1200,
    height: 630,
  });
}, 30_000);

it("kapalı koleksiyonda 404, okuma hatasında 503", async () => {
  shared.get_shared_collection.mockResolvedValue(ok(null));
  expect((await share_card_response("s")).status).toBe(404);
  shared.get_shared_collection.mockResolvedValue(fail("x"));
  expect((await share_card_response("s")).status).toBe(503);
});
