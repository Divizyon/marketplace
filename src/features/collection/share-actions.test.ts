// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ok } from "@/shared/result";
import { fake_db } from "./__fixtures__/db";

const { db, isProgramTeam, get_shared_collection, qr_png } = vi.hoisted(() => ({
  db: { current: null as unknown },
  isProgramTeam: vi.fn(),
  get_shared_collection: vi.fn(),
  qr_png: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "ornek.test" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/lib/auth/permissions", () => ({
  isProgramTeam,
  PROGRAM_TEAM_REQUIRED: "Bu sayfa yalnızca Program Ekibine açıktır.",
}));
vi.mock("@/shared/qr/qr", () => ({ qr_png, qr_svg: vi.fn() }));
vi.mock("./queries", () => ({}));
vi.mock("./shared-collection", () => ({ get_shared_collection }));

import { set_collection_embed } from "./actions";
import { get_collection_qr_png } from "./share-actions";
import { COLLECTION_QR_UNAVAILABLE, COLLECTION_STALE_ERROR } from "./types";

const ID = "00000000-0000-4000-8000-0000000000aa";
const fake = fake_db();

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  isProgramTeam.mockReset().mockResolvedValue(true);
});

describe("set_collection_embed", () => {
  it("Program Ekibi değilse ya da değer biçimsizse yazmaz", async () => {
    isProgramTeam.mockResolvedValueOnce(false);
    expect((await set_collection_embed(ID, true)).ok).toBe(false);
    expect((await set_collection_embed("x", true)).ok).toBe(false);
    expect((await set_collection_embed(ID, "true" as unknown as boolean)).ok).toBe(false);
    expect(fake.calls).toEqual([]);
  });

  it("yalnızca izin kolonunu yazar", async () => {
    const saved = { allow_embed: true, updated_at: "2026-12-15T22:30:00+00:00" };
    fake.reply("collections.update", { data: [saved] });
    expect(await set_collection_embed(ID, true)).toEqual({ ok: true, ...saved });
    expect(fake.calls_to("collections.update")).toEqual([
      expect.objectContaining({ payload: { allow_embed: true }, filters: [["eq", "id", ID]] }),
    ]);
  });

  it("koleksiyon silindiyse bildirir", async () => {
    fake.reply("collections.update", { data: [] });
    expect(await set_collection_embed(ID, true)).toEqual({
      ok: false,
      error: COLLECTION_STALE_ERROR,
    });
  });
});

describe("get_collection_qr_png", () => {
  it("giriş istemez; yayındaki koleksiyonun adresini ?via=qr ile kodlar", async () => {
    isProgramTeam.mockResolvedValue(false);
    get_shared_collection.mockResolvedValue(ok({ slug: "saglik" }));
    qr_png.mockResolvedValue(Buffer.from("png"));
    expect(await get_collection_qr_png("saglik")).toEqual({ ok: true, png_base64: "cG5n" });
    expect(qr_png).toHaveBeenCalledWith("https://ornek.test/collections/saglik?via=qr");
  });

  it("kapalı koleksiyonda QR vermez", async () => {
    get_shared_collection.mockResolvedValue(ok(null));
    expect(await get_collection_qr_png("saglik")).toEqual({
      ok: false,
      error: COLLECTION_QR_UNAVAILABLE,
    });
  });
});
