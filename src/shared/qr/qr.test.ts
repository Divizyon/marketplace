// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { qr_png, qr_svg, QR_PNG_MIN_SIZE } from "./qr";

vi.mock("server-only", () => ({}));

const URL_TEXT = "https://marketplace.divizyon.dev/s/ABCD2345?via=qr";

describe("qr_svg", () => {
  it("kare viewBox'lı geçerli bir SVG üretir", () => {
    const svg = qr_svg(URL_TEXT);
    const match = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(match?.[1]).toBe(match?.[2]);
  });

  it("aynı girdiye aynı çıktıyı verir", () => {
    expect(qr_svg(URL_TEXT)).toBe(qr_svg(URL_TEXT));
  });

  it("boş metinde ve kapasiteyi aşan metinde hata verir", () => {
    expect(() => qr_svg("")).toThrow();
    expect(() => qr_svg("A".repeat(20_000))).toThrow(RangeError);
  });
});

describe("qr_png", () => {
  it("varsayılan olarak 1000×1000 PNG üretir", async () => {
    const meta = await sharp(await qr_png(URL_TEXT)).metadata();
    expect(meta).toMatchObject({ format: "png", width: QR_PNG_MIN_SIZE, height: QR_PNG_MIN_SIZE });
  });

  it("1000'den küçük boyutu reddeder", async () => {
    await expect(qr_png(URL_TEXT, 500)).rejects.toThrow(RangeError);
  });
});
