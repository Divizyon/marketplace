// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";
import type { PublicProfile } from "./public-profile";
import { shareCardVersion } from "./share-card-version";

const mocks = vi.hoisted(() => ({
  getPublicProfile: vi.fn(),
  signAvatarKeys: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock("./public-queries", () => ({ getPublicProfile: mocks.getPublicProfile }));
vi.mock("@/shared/participant-profile/avatar-urls", () => ({
  signAvatarKeys: mocks.signAvatarKeys,
}));

import { profile_share_card_response } from "./share-card";

// Sentetik veri.
const PROFILE: PublicProfile = {
  user_id: "00000000-0000-4000-8000-000000000001",
  name: "Ayşe",
  surname: "Yılmaz",
  avatar_url: "u1/a.jpg",
  headline: "Ön yüz geliştirici",
  bio: null,
  show_periods: true,
  show_badges: true,
  show_collaborators: true,
  show_timeline: true,
  accepts_contact_requests: false,
};
const SIGNED = "https://example.invalid/storage/u1/a.jpg?token=x";
const VERSION = shareCardVersion(PROFILE);

let png: Buffer;
const fetch_mock = vi.fn();

beforeAll(async () => {
  png = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 120, b: 60 } },
  })
    .png()
    .toBuffer();
});

beforeEach(() => {
  mocks.getPublicProfile.mockReset().mockResolvedValue(ok(PROFILE));
  mocks.signAvatarKeys.mockReset().mockResolvedValue(new Map([[PROFILE.avatar_url, SIGNED]]));
  fetch_mock
    .mockReset()
    .mockResolvedValue(
      new Response(new Uint8Array(png), { headers: { "content-type": "image/png" } }),
    );
  vi.stubGlobal("fetch", fetch_mock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function expectPng(response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("public, s-maxage=300");
  expect(await sharp(await response.arrayBuffer()).metadata()).toMatchObject({
    format: "png",
    width: 1200,
    height: 630,
  });
}

describe("profile_share_card_response (AC-7.1.1-05, PO kararı 17 Ara)", () => {
  it("güncel sürümde fotoğraflı 1200×630 PNG üretir; fotoğraf imzalı adresten indirilir", async () => {
    await expectPng(await profile_share_card_response(PROFILE.user_id, VERSION));
    expect(mocks.signAvatarKeys).toHaveBeenCalledWith(expect.anything(), ["u1/a.jpg"]);
    expect(fetch_mock).toHaveBeenCalledWith(SIGNED, expect.objectContaining({ redirect: "error" }));
  }, 30_000);

  it("eski ya da geçersiz sürüm 404 (koşul 2)", async () => {
    const old = shareCardVersion({ ...PROFILE, avatar_url: "u1/eski.jpg" });
    expect((await profile_share_card_response(PROFILE.user_id, old)).status).toBe(404);

    mocks.getPublicProfile.mockClear();
    expect((await profile_share_card_response(PROFILE.user_id, "../x")).status).toBe(404);
    expect(mocks.getPublicProfile).not.toHaveBeenCalled();
  });

  it("kapalı ya da pasif profilde 404, okuma hatasında 503 (no-store)", async () => {
    mocks.getPublicProfile.mockResolvedValue(ok(null));
    const notFound = await profile_share_card_response(PROFILE.user_id, VERSION);
    expect(notFound.status).toBe(404);
    expect(notFound.headers.get("Cache-Control")).toBe("no-store");
    mocks.getPublicProfile.mockResolvedValue(fail("x"));
    const error = await profile_share_card_response(PROFILE.user_id, VERSION);
    expect(error.status).toBe(503);
    expect(error.headers.get("Cache-Control")).toBe("no-store");
  });

  it("fotoğraf gizliyse (avatar_url boş) imza ve indirme yok, varsayılan görsel (koşul 1)", async () => {
    const hidden = { ...PROFILE, avatar_url: null };
    mocks.getPublicProfile.mockResolvedValue(ok(hidden));
    await expectPng(await profile_share_card_response(PROFILE.user_id, shareCardVersion(hidden)));
    expect(mocks.signAvatarKeys).not.toHaveBeenCalled();
    expect(fetch_mock).not.toHaveBeenCalled();
  }, 30_000);

  it("fotoğraf alınamazsa ya da desteklenmeyen türdeyse kart yine üretilir", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    fetch_mock.mockRejectedValueOnce(new Error("timeout"));
    await expectPng(await profile_share_card_response(PROFILE.user_id, VERSION));

    fetch_mock.mockResolvedValueOnce(
      new Response(new Uint8Array(png), { headers: { "content-type": "image/webp" } }),
    );
    await expectPng(await profile_share_card_response(PROFILE.user_id, VERSION));

    mocks.signAvatarKeys.mockResolvedValueOnce(new Map([[PROFILE.avatar_url, null]]));
    fetch_mock.mockClear();
    await expectPng(await profile_share_card_response(PROFILE.user_id, VERSION));
    expect(fetch_mock).not.toHaveBeenCalled();
    spy.mockRestore();
  }, 60_000);
});
