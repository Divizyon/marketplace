// @vitest-environment node
import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";

const shared = vi.hoisted(() => ({
  get_shared_collection: vi.fn(),
  list_shared_products: vi.fn(),
  read_collection_cover_data: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./shared-collection", () => shared);

import { share_card_response } from "./share-card";

beforeEach(() => {
  shared.get_shared_collection
    .mockReset()
    .mockResolvedValue(ok({ id: "k", slug: "s", title: "Şehir İçin Çözümler", description: null }));
  shared.list_shared_products.mockReset().mockResolvedValue(ok({ total: 4, products: [] }));
  shared.read_collection_cover_data.mockReset().mockResolvedValue(null);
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

it("koleksiyonun kapağı varsa onu okur, yoksa okumaz (AC-8.2.3-01)", async () => {
  expect((await share_card_response("s")).status).toBe(200);
  expect(shared.read_collection_cover_data).not.toHaveBeenCalled();

  const png = await sharp({
    create: { width: 16, height: 9, channels: 3, background: "#336699" },
  })
    .png()
    .toBuffer();
  shared.get_shared_collection.mockResolvedValue(
    ok({ id: "k", slug: "s", title: "Kapaklı", description: null, cover_path: "k/kapak.jpg" }),
  );
  shared.read_collection_cover_data.mockResolvedValue(
    `data:image/png;base64,${png.toString("base64")}`,
  );
  expect((await share_card_response("s")).status).toBe(200);
  expect(shared.read_collection_cover_data).toHaveBeenCalledWith("k/kapak.jpg");
}, 30_000);

it("kapalı koleksiyonda 404, okuma hatasında 503", async () => {
  shared.get_shared_collection.mockResolvedValue(ok(null));
  expect((await share_card_response("s")).status).toBe(404);
  shared.get_shared_collection.mockResolvedValue(fail("x"));
  expect((await share_card_response("s")).status).toBe(503);
});
