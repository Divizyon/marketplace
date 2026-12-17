// @vitest-environment node
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";
import type { ProfileCardData } from "./card-data";

const mocks = vi.hoisted(() => ({
  getProfileCardData: vi.fn(),
  resolveSiteOrigin: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("./card-data", () => ({
  getProfileCardData: (...args: unknown[]) => mocks.getProfileCardData(...args),
}));
vi.mock("./short-link", () => ({
  buildProfileShortUrl: (origin: string, shortCode: string) =>
    `${origin.replace(/\/+$/, "")}/p/${shortCode.trim().toUpperCase()}`,
  resolveSiteOrigin: (...args: unknown[]) => mocks.resolveSiteOrigin(...args),
}));

import { profileCardResponse } from "./card-image";

const DATA: ProfileCardData = {
  user_id: "00000000-0000-4000-8000-000000000001",
  name: "Ayşe",
  surname: "Yılmaz",
  headline: "Ön yüz geliştirici",
  photo_data_url: null,
  featured_count: 2,
  short_code: "ABCD2345",
};

describe("profileCardResponse (T-116 · AC-7.2.4-01..03)", () => {
  beforeEach(() => {
    mocks.getProfileCardData.mockReset().mockResolvedValue(ok(DATA));
    mocks.resolveSiteOrigin.mockReset().mockResolvedValue("https://marketplace.divizyon.dev");
  });

  it("produces 1080x1080 PNG attachment for size=square", async () => {
    const response = await profileCardResponse(DATA.user_id, "square");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Disposition")).toContain("profil-karti-1080x1080.png");

    const meta = await sharp(await response.arrayBuffer()).metadata();
    expect(meta).toMatchObject({ format: "png", width: 1080, height: 1080 });
  }, 30_000);

  it("produces 1200x630 PNG attachment for size=landscape", async () => {
    const response = await profileCardResponse(DATA.user_id, "landscape");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Disposition")).toContain("profil-karti-1200x630.png");

    const meta = await sharp(await response.arrayBuffer()).metadata();
    expect(meta).toMatchObject({ format: "png", width: 1200, height: 630 });
  }, 30_000);

  it("returns 400 on unsupported size", async () => {
    const response = await profileCardResponse(DATA.user_id, "tiny");
    expect(response.status).toBe(400);
    expect(mocks.getProfileCardData).not.toHaveBeenCalled();
  });

  it("returns 404 with no-store when profile is closed or passive", async () => {
    mocks.getProfileCardData.mockResolvedValueOnce(ok(null));
    const response = await profileCardResponse(DATA.user_id, "square");
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("returns 503 when card data cannot be loaded", async () => {
    mocks.getProfileCardData.mockResolvedValueOnce(fail("db hatası"));
    const response = await profileCardResponse(DATA.user_id, "landscape");
    expect(response.status).toBe(503);
  });
});
