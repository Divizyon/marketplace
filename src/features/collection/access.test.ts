// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const { db } = vi.hoisted(() => ({ db: { current: null as unknown } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    if (!db.current) throw new Error("bağlantı yok");
    return db.current;
  },
}));

import { record_collection_product_open, record_collection_visit } from "./access-actions";

const ID = "00000000-0000-4000-8000-0000000000aa";
const PRODUCT = "00000000-0000-4000-8000-0000000000c1";
const RPC = "rpc.record_collection_access";
const fake = fake_db();

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  vi.spyOn(console, "error")
    .mockReset()
    .mockImplementation(() => {});
});

describe("koleksiyon erişim sayımı (US-8.2.4)", () => {
  it.each([
    ["qr", "qr"],
    ["page", "page"],
    ["embed", "page"],
    [undefined, "page"],
    [["qr"], "page"],
  ])("via=%j ziyareti %s kanalına yazar", async (via, channel) => {
    await record_collection_visit(ID, via);
    expect(fake.calls_to(RPC).map((call) => call.payload)).toEqual([
      { p_collection_id: ID, p_channel: channel },
    ]);
  });

  it("ürün açılışını ürün kimliğiyle yazar", async () => {
    await record_collection_product_open(ID, PRODUCT);
    expect(fake.calls_to(RPC).map((call) => call.payload)).toEqual([
      { p_collection_id: ID, p_product_id: PRODUCT },
    ]);
  });

  it("geçersiz kimlikte veritabanına gitmez", async () => {
    await record_collection_visit("x", "qr");
    await record_collection_product_open(ID, { id: PRODUCT });
    expect(fake.calls).toHaveLength(0);
  });

  it("veritabanı hatası ve bağlantı kopması ziyaretçiye yansımaz, loglanır", async () => {
    fake.reply(RPC, { error: { code: "500", message: "hata" } });
    await expect(record_collection_visit(ID, "page")).resolves.toBeUndefined();
    db.current = null;
    await expect(record_collection_visit(ID, "page")).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
