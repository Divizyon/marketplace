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

import { computeProfileCardLayout, profileCardResponse } from "./card-image";

const DATA: ProfileCardData = {
  user_id: "00000000-0000-4000-8000-000000000001",
  name: "Ayşe",
  surname: "Yılmaz",
  headline: "Ön yüz geliştirici",
  photo_data_url: null,
  featured_count: 2,
  short_code: "ABCD2345",
};

const SEED_DATA: ProfileCardData = {
  ...DATA,
  name: "Seed Katılımcı",
  surname: "03",
};

const LONG_PREVIEW_ORIGIN =
  "https://marketplace-git-feature-cu-z8r3febr38-divizyon-preview.vercel.app";

async function countDarkPixels(
  png: Buffer,
  region: { left: number; top: number; width: number; height: number },
): Promise<number> {
  const { data, info } = await sharp(png)
    .extract(region)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let dark = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i] < 120 && data[i + 1] < 120 && data[i + 2] < 120) dark += 1;
  }
  return dark;
}

describe("computeProfileCardLayout", () => {
  it("keeps QR, padding and text columns within 1080x1080 square card bounds", () => {
    const layout = computeProfileCardLayout("square", "Seed Katılımcı 03");
    expect(layout.padding * 2 + layout.qrBoxWidth).toBe(layout.width);
    expect(
      layout.qrBoxBorder * 2 +
        layout.qrBoxPadding * 2 +
        layout.qrLabelMaxWidth +
        layout.qrBoxGap +
        layout.qrSize,
    ).toBe(layout.qrBoxWidth);
    expect(layout.avatarSize + layout.profileGap + layout.nameMaxWidth).toBe(layout.innerWidth);
    expect(layout.qrLabelMaxWidth).toBeGreaterThan(0);
    expect(layout.nameMaxWidth).toBeGreaterThan(0);
  });

  it("keeps QR box, left column and padding within 1200x630 landscape card bounds", () => {
    const layout = computeProfileCardLayout("landscape", "Seed Katılımcı 03");
    expect(
      layout.accentBorder +
        layout.padding * 2 +
        layout.leftColumnWidth +
        layout.mainGap +
        layout.qrBoxWidth,
    ).toBe(layout.width);
    expect(layout.qrBoxWidth).toBe(
      layout.qrSize + layout.qrBoxPadding * 2 + layout.qrBoxBorder * 2,
    );
    expect(layout.avatarSize + layout.profileGap + layout.nameMaxWidth).toBe(
      layout.leftColumnWidth,
    );
    expect(layout.nameMaxWidth).toBeGreaterThan(500);
  });

  it("scales name font size down for longer names so full name fits without clipping", () => {
    const shortName = computeProfileCardLayout("landscape", "Ayşe Yılmaz");
    const seedName = computeProfileCardLayout("landscape", "Seed Katılımcı 03");
    const veryLongName = computeProfileCardLayout(
      "landscape",
      "Seed Katılımcı Uzun İsim ve Soyisim 03",
    );

    expect(seedName.nameFontSize).toBeLessThan(shortName.nameFontSize);
    expect(veryLongName.nameFontSize).toBeLessThan(seedName.nameFontSize);
  });
});

describe("profileCardResponse (T-116 · AC-7.2.4-01..03)", () => {
  beforeEach(() => {
    mocks.getProfileCardData.mockReset().mockResolvedValue(ok(DATA));
    mocks.resolveSiteOrigin.mockReset().mockResolvedValue("https://marketplace.divizyon.dev");
  });

  it("produces 1080x1080 PNG attachment for size=square", async () => {
    const response = await profileCardResponse(DATA.user_id, "square");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, s-maxage=300");
    expect(response.headers.get("Content-Disposition")).toContain("profil-karti-1080x1080.png");

    const meta = await sharp(await response.arrayBuffer()).metadata();
    expect(meta).toMatchObject({ format: "png", width: 1080, height: 1080 });
  }, 30_000);

  it("produces 1200x630 PNG attachment for size=landscape", async () => {
    const response = await profileCardResponse(DATA.user_id, "landscape");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, s-maxage=300");
    expect(response.headers.get("Content-Disposition")).toContain("profil-karti-1200x630.png");

    const meta = await sharp(await response.arrayBuffer()).metadata();
    expect(meta).toMatchObject({ format: "png", width: 1200, height: 630 });
  }, 30_000);

  it("keeps QR completely inside 1080x1080 card padding even with a long preview URL", async () => {
    mocks.getProfileCardData.mockResolvedValueOnce(ok(SEED_DATA));
    mocks.resolveSiteOrigin.mockResolvedValueOnce(LONG_PREVIEW_ORIGIN);

    const response = await profileCardResponse(SEED_DATA.user_id, "square");
    expect(response.status).toBe(200);

    const png = Buffer.from(await response.arrayBuffer());
    const layout = computeProfileCardLayout("square", `${SEED_DATA.name} ${SEED_DATA.surname}`);

    const rightMarginDark = await countDarkPixels(png, {
      left: layout.width - layout.padding + 8,
      top: 700,
      width: layout.padding - 8,
      height: 320,
    });
    expect(rightMarginDark).toBe(0);

    const qrLeft =
      layout.width - layout.padding - layout.qrBoxBorder - layout.qrBoxPadding - layout.qrSize;
    const qrTop =
      layout.height - layout.padding - layout.qrBoxBorder - layout.qrBoxPadding - layout.qrSize;
    const qrDark = await countDarkPixels(png, {
      left: qrLeft,
      top: qrTop,
      width: layout.qrSize,
      height: layout.qrSize,
    });
    expect(qrDark).toBeGreaterThan(1000);
  }, 30_000);

  it("keeps QR inside bounds and renders long names cleanly on 1200x630 card", async () => {
    mocks.getProfileCardData.mockResolvedValueOnce(
      ok({
        ...SEED_DATA,
        name: "Seed Katılımcı Uzun İsim",
        surname: "03",
      }),
    );
    mocks.resolveSiteOrigin.mockResolvedValueOnce(LONG_PREVIEW_ORIGIN);

    const response = await profileCardResponse(SEED_DATA.user_id, "landscape");
    expect(response.status).toBe(200);

    const png = Buffer.from(await response.arrayBuffer());
    const layout = computeProfileCardLayout("landscape", "Seed Katılımcı Uzun İsim 03");

    const rightMarginDark = await countDarkPixels(png, {
      left: layout.width - layout.padding + 8,
      top: layout.padding,
      width: layout.padding - 8,
      height: layout.height - layout.padding * 2,
    });
    expect(rightMarginDark).toBe(0);

    const qrLeft =
      layout.width - layout.padding - layout.qrBoxBorder - layout.qrBoxPadding - layout.qrSize;
    const qrDark = await countDarkPixels(png, {
      left: qrLeft,
      top: 120,
      width: layout.qrSize,
      height: 300,
    });
    expect(qrDark).toBeGreaterThan(1000);
  }, 30_000);

  it("returns 400 with no-store on unsupported size", async () => {
    const response = await profileCardResponse(DATA.user_id, "tiny");
    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.getProfileCardData).not.toHaveBeenCalled();
  });

  it("returns 404 with no-store when profile is closed or passive", async () => {
    mocks.getProfileCardData.mockResolvedValueOnce(ok(null));
    const response = await profileCardResponse(DATA.user_id, "square");
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("returns 503 with no-store when card data cannot be loaded", async () => {
    mocks.getProfileCardData.mockResolvedValueOnce(fail("db hatası"));
    const response = await profileCardResponse(DATA.user_id, "landscape");
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
