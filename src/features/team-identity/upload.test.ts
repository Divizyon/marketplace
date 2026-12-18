// @vitest-environment node
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
const getSessionUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSessionUser: () => getSessionUser() }));
const require_editor = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  TEAM_IDENTITY_EDITOR_REQUIRED: "yetki yok",
  require_team_identity_editor: () => require_editor(),
}));
const upload = vi.fn();
const bucket = vi.fn<(name: string) => object>(() => ({
  upload,
  createSignedUrls: async (keys: string[]) => ({
    data: keys.map((path) => ({ path, signedUrl: "https://ornek.test/imzali", error: null })),
    error: null,
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ storage: { from: bucket } }),
}));

const { upload_team_image } = await import("./upload");

const TEAM = "00000000-0000-4000-8000-000000000001";

async function image_request(
  kind: string,
  size: { width: number; height: number },
  crop = { ...size },
) {
  const png = await sharp({ create: { ...size, channels: 3, background: "#336699" } })
    .png()
    .toBuffer();
  const form_data = new FormData();
  form_data.set("kind", kind);
  form_data.set("file", new File([new Uint8Array(png)], "gorsel.png", { type: "image/png" }));
  form_data.set("crop_x", "0");
  form_data.set("crop_y", "0");
  form_data.set("crop_width", String(crop.width));
  form_data.set("crop_height", String(crop.height));
  return new Request("https://ornek.test/yukle", { method: "POST", body: form_data });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getSessionUser.mockResolvedValue({ id: "kisi-1" });
  require_editor.mockResolvedValue(undefined);
  upload.mockResolvedValue({ data: {}, error: null });
});

describe("upload_team_image (AC-7.3.2-02)", () => {
  it("kare logoyu ekibin klasörüne yazar ve yolunu döndürür", async () => {
    const { status, body } = await upload_team_image(
      TEAM,
      await image_request("logo", { width: 400, height: 300 }, { width: 300, height: 300 }),
    );
    expect(status).toBe(201);
    if (!body.ok) throw new Error(body.error);
    expect(body.image.path).toMatch(new RegExp(`^${TEAM}/[0-9a-f-]{36}\\.png$`));
    expect(bucket).toHaveBeenCalledWith("marketplace-team-images");
    const stored = await sharp(upload.mock.calls[0][1] as Buffer).metadata();
    expect([stored.width, stored.height]).toEqual([300, 300]);
  });

  it("küçük ya da yanlış oranlı görseli kaydetmez", async () => {
    const small = await upload_team_image(
      TEAM,
      await image_request("logo", { width: 200, height: 200 }),
    );
    expect(small).toMatchObject({
      status: 422,
      body: { error: "Logo en az 256×256 piksel olmalı." },
    });
    const square_cover = await upload_team_image(
      TEAM,
      await image_request("cover", { width: 1300, height: 1300 }),
    );
    expect(square_cover.status).toBe(422);
    expect(upload).not.toHaveBeenCalled();
  });

  it("oturumsuz ve yetkisiz isteği gövdeyi okumadan reddeder", async () => {
    const request = await image_request("logo", { width: 300, height: 300 });
    getSessionUser.mockResolvedValueOnce(null);
    expect((await upload_team_image(TEAM, request)).status).toBe(401);
    require_editor.mockRejectedValueOnce(new Error("yetki yok"));
    expect((await upload_team_image(TEAM, request)).status).toBe(403);
    require_editor.mockRejectedValueOnce(new Error("bağlantı yok"));
    expect((await upload_team_image(TEAM, request)).status).toBe(500);
    expect(request.bodyUsed).toBe(false);
    expect((await upload_team_image("kotu-id", request)).status).toBe(404);
  });
});
