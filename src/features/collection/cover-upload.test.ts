// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";

const {
  db,
  storage,
  session,
  isProgramTeam,
  process_image,
  signStorageKeys,
  revalidateTag,
  updateTag,
} = vi.hoisted(() => ({
  db: { current: null as unknown },
  storage: { upload: vi.fn(), remove: vi.fn(), bucket: [] as string[] },
  session: vi.fn(),
  isProgramTeam: vi.fn(),
  process_image: vi.fn(),
  signStorageKeys: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag, updateTag }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: session }));
vi.mock("@/lib/auth/permissions", () => ({ isProgramTeam, PROGRAM_TEAM_REQUIRED: "Yetki yok." }));
vi.mock("@/shared/images/processing", () => ({ process_image }));
vi.mock("@/shared/product-images/signed-urls", () => ({
  SIGNED_URL_TTL_SECONDS: 300,
  signStorageKeys,
}));

import { COLLECTION_COVER_BUCKET, COLLECTION_COVER_RULE } from "./cover-rules";
import { remove_cover_file, upload_collection_cover } from "./cover-upload";
import { COLLECTION_INVALID_FORM, COLLECTION_STALE_ERROR } from "./types";

const ID = "00000000-0000-4000-8000-0000000000aa";
const V1 = "2026-12-17T09:05:00.654321+00:00";
const V2 = "2026-12-17T09:06:00.123456+00:00";
const OLD = `${ID}/eski.jpg`;
const PROCESSED = {
  ok: true,
  data: { buffer: Buffer.from("x"), extension: "jpg", contentType: "image/jpeg" },
};

const fake = fake_db();

function request(version = V1) {
  const form = new FormData();
  form.append("file", new File(["görsel"], "kapak.jpg", { type: "image/jpeg" }));
  form.append("version", version);
  form.append("crop_x", "0");
  form.append("crop_y", "0");
  form.append("crop_width", "1280");
  form.append("crop_height", "720");
  return new Request("http://localhost/review/collections/x/cover", { method: "POST", body: form });
}

beforeEach(() => {
  fake.reset();
  storage.bucket.length = 0;
  db.current = {
    ...fake.client,
    storage: {
      from: (bucket: string) => {
        storage.bucket.push(bucket);
        return { upload: storage.upload, remove: storage.remove };
      },
    },
  };
  vi.spyOn(console, "error").mockImplementation(() => {});
  session.mockReset().mockResolvedValue({ id: "u1" });
  isProgramTeam.mockReset().mockResolvedValue(true);
  process_image.mockReset().mockResolvedValue(PROCESSED);
  storage.upload.mockReset().mockResolvedValue({ error: null });
  storage.remove.mockReset().mockResolvedValue({ error: null });
  revalidateTag.mockReset();
  updateTag.mockReset();
  signStorageKeys
    .mockReset()
    .mockImplementation(
      async (_client: unknown, keys: string[]) => new Map(keys.map((k) => [k, `signed:${k}`])),
    );
  fake.reply("collections.select", { data: [{ cover_path: OLD, updated_at: V1 }] });
  fake.reply("collections.update", { data: [{ updated_at: V2 }] });
});
afterEach(() => vi.restoreAllMocks());

describe("upload_collection_cover (AC-8.1.1-01)", () => {
  it("işler, yükler, koşullu kaydeder, eski dosyayı siler ve yeni sürümü döner", async () => {
    const { status, body } = await upload_collection_cover(ID, request());

    expect(status).toBe(201);
    expect(process_image).toHaveBeenCalledWith(expect.any(Buffer), {
      rule: COLLECTION_COVER_RULE,
      crop: { x: 0, y: 0, width: 1280, height: 720 },
    });
    const [path, , options] = storage.upload.mock.calls[0];
    expect(path).toMatch(new RegExp(`^${ID}/[0-9a-f-]{36}\\.jpg$`));
    expect(options).toMatchObject({ upsert: false, contentType: "image/jpeg" });
    expect(fake.calls_to("collections.update")[0]).toMatchObject({
      payload: { cover_path: path },
      filters: [
        ["eq", "id", ID],
        ["eq", "updated_at", V1],
      ],
    });
    expect(storage.remove).toHaveBeenCalledWith([OLD]);
    expect(storage.bucket.every((bucket) => bucket === COLLECTION_COVER_BUCKET)).toBe(true);
    expect(signStorageKeys).toHaveBeenCalledWith(db.current, [path], COLLECTION_COVER_BUCKET);
    expect(body).toEqual({ ok: true, image: { path, url: `signed:${path}` }, updated_at: V2 });
    expect(revalidateTag).toHaveBeenCalledWith("showcase:collections", "max");
    expect(revalidateTag).toHaveBeenCalledWith(`showcase:collection-id:${ID}`, "max");
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("önceki kapak yoksa dosya silmez", async () => {
    fake.reply("collections.select", { data: [{ cover_path: null, updated_at: V1 }] });
    expect((await upload_collection_cover(ID, request())).status).toBe(201);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("oturum, yetki ve kimlik denetlenir; dosya işlenmez", async () => {
    session.mockResolvedValueOnce(null);
    expect((await upload_collection_cover(ID, request())).status).toBe(401);
    isProgramTeam.mockResolvedValueOnce(false);
    expect(await upload_collection_cover(ID, request())).toEqual({
      status: 403,
      body: { ok: false, error: "Yetki yok." },
    });
    expect((await upload_collection_cover("x", request())).status).toBe(404);
    expect(process_image).not.toHaveBeenCalled();
  });

  it("sürüm biçimi bozuksa yazmaz", async () => {
    expect(await upload_collection_cover(ID, request("dün"))).toEqual({
      status: 400,
      body: { ok: false, error: COLLECTION_INVALID_FORM },
    });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("işleme hatasını olduğu gibi döner", async () => {
    process_image.mockResolvedValue({ ok: false, error: COLLECTION_COVER_RULE.messages.too_small });
    expect(await upload_collection_cover(ID, request())).toEqual({
      status: 422,
      body: { ok: false, error: COLLECTION_COVER_RULE.messages.too_small },
    });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("ekran eski sürümdeyse dosya yüklenmez", async () => {
    fake.reply("collections.select", { data: [{ cover_path: OLD, updated_at: V2 }] });
    expect(await upload_collection_cover(ID, request())).toEqual({
      status: 409,
      body: { ok: false, error: COLLECTION_STALE_ERROR },
    });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("araya kayıt girerse yeni dosyayı siler, eskisine dokunmaz", async () => {
    fake.reply("collections.update", { data: [] });
    expect((await upload_collection_cover(ID, request())).status).toBe(409);
    const [path] = storage.upload.mock.calls[0];
    expect(storage.remove).toHaveBeenCalledTimes(1);
    expect(storage.remove).toHaveBeenCalledWith([path]);
  });

  it("Storage yüklemesi düşerse koleksiyona yazmaz", async () => {
    storage.upload.mockResolvedValue({ error: { message: "kural" } });
    expect((await upload_collection_cover(ID, request())).status).toBe(500);
    expect(fake.calls_to("collections.update")).toHaveLength(0);
  });

  it("çok büyük gövde okunmadan reddedilir", async () => {
    const big = new Request("http://localhost/x", {
      method: "POST",
      headers: { "content-length": String(10 * 1024 * 1024) },
      body: "x",
    });
    expect((await upload_collection_cover(ID, big)).status).toBe(413);
  });
});

describe("remove_cover_file", () => {
  it("silme hatası akışı durdurmaz, loglanır", async () => {
    storage.remove.mockResolvedValue({ error: { message: "kullanımda" } });
    await expect(remove_cover_file(db.current as never, OLD)).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
