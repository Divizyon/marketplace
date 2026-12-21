import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const { db, isProgramTeam, remove_cover_file, revalidateTag, updateTag } = vi.hoisted(() => ({
  db: { current: null as unknown },
  isProgramTeam: vi.fn(),
  remove_cover_file: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag, updateTag }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/lib/auth/permissions", () => ({ isProgramTeam, PROGRAM_TEAM_REQUIRED: "Yetki yok." }));
vi.mock("./cover-upload", () => ({ remove_cover_file }));

import { remove_collection_cover } from "./cover-actions";
import { COLLECTION_INVALID_FORM, COLLECTION_STALE_ERROR } from "./types";

const ID = "00000000-0000-4000-8000-0000000000aa";
const V1 = "2026-12-17T09:05:00.654321+00:00";
const V2 = "2026-12-17T09:06:00.123456+00:00";
const OLD = `${ID}/eski.jpg`;
const fake = fake_db();

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  isProgramTeam.mockReset().mockResolvedValue(true);
  remove_cover_file.mockReset();
  revalidateTag.mockReset();
  updateTag.mockReset();
  fake.reply("collections.select", { data: [{ cover_path: OLD, updated_at: V1 }] });
  fake.reply("collections.update", { data: [{ updated_at: V2 }] });
});

describe("remove_collection_cover (AC-8.1.1-01)", () => {
  it("önce koleksiyondan çıkarır, sonra dosyayı siler", async () => {
    expect(await remove_collection_cover(ID, V1)).toEqual({ ok: true, updated_at: V2 });
    expect(fake.calls_to("collections.update")[0]).toMatchObject({
      payload: { cover_path: null },
      filters: [
        ["eq", "id", ID],
        ["eq", "updated_at", V1],
      ],
    });
    expect(remove_cover_file).toHaveBeenCalledWith(fake.client, OLD);
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(updateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`);
  });

  it("yetkisiz kullanıcı ve bozuk girdi yazamaz", async () => {
    isProgramTeam.mockResolvedValueOnce(false);
    expect(await remove_collection_cover(ID, V1)).toEqual({ ok: false, error: "Yetki yok." });
    expect(await remove_collection_cover("x", V1)).toEqual({
      ok: false,
      error: COLLECTION_INVALID_FORM,
    });
    expect(fake.calls_to("collections.update")).toHaveLength(0);
  });

  it("araya kayıt girdiyse dosyaya dokunmaz", async () => {
    fake.reply("collections.update", { data: [] });
    expect(await remove_collection_cover(ID, V1)).toEqual({
      ok: false,
      error: COLLECTION_STALE_ERROR,
    });
    expect(remove_cover_file).not.toHaveBeenCalled();
  });
});
