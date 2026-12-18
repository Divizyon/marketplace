// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const { db, requireProgramTeam } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));

import { parse_stats_range } from "./stats";
import { get_collection_stats } from "./stats-queries";
import { COLLECTION_LOAD_FAILED, COLLECTION_NO_ACCESS } from "./types";

const ID = "00000000-0000-4000-8000-0000000000aa";
const RPC = "rpc.get_collection_access_stats";
const WEEK = parse_stats_range("7");

const fake = fake_db();
beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
});

describe("get_collection_stats (AC-8.2.4-02)", () => {
  it("yetkisizse veri okunmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("yetki yok"));
    await expect(get_collection_stats(ID, WEEK)).rejects.toThrow("yetki yok");
    expect(fake.calls).toHaveLength(0);
  });

  it("ziyaret satırını ve ürün açılışlarını ayırır; sıra korunur", async () => {
    const none = { page: 0, qr: 0, embed: 0 };
    fake.reply(RPC, {
      data: [
        { product_id: null, name: null, page: 9, qr: 2, embed: 1, opens: 0 },
        { product_id: "b", name: "B", ...none, opens: 5 },
        { product_id: "a", name: "A", ...none, opens: 3 },
      ],
    });
    expect(await get_collection_stats(ID, WEEK)).toEqual({
      ok: true,
      data: {
        page: 9,
        qr: 2,
        embed: 1,
        products: [
          { product_id: "b", name: "B", opens: 5 },
          { product_id: "a", name: "A", opens: 3 },
        ],
      },
    });
  });

  it("gün sayısını gönderir; Tümü'nde göndermez", async () => {
    await get_collection_stats(ID, WEEK);
    await get_collection_stats(ID, parse_stats_range("all"));
    expect(fake.calls_to(RPC).map((call) => call.payload)).toEqual([
      { p_collection_id: ID, p_days: 7 },
      { p_collection_id: ID, p_days: undefined },
    ]);
  });

  it("koleksiyon yoksa ya da kimlik bozuksa null, hatada kullanıcı metni döner", async () => {
    expect(await get_collection_stats(ID, WEEK)).toEqual({ ok: true, data: null });
    expect(await get_collection_stats("x", WEEK)).toEqual({ ok: true, data: null });
    fake.reply(RPC, { error: { code: "42501" } }, { error: { code: "XX000" } });
    expect(await get_collection_stats(ID, WEEK)).toEqual({
      ok: false,
      error: COLLECTION_NO_ACCESS,
    });
    expect(await get_collection_stats(ID, WEEK)).toEqual({
      ok: false,
      error: COLLECTION_LOAD_FAILED,
    });
  });
});
