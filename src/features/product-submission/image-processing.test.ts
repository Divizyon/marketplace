// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { detectImageFormat, processImage } = await import("./image-processing");
const { IMAGE_MESSAGES, MAX_IMAGE_BYTES } = await import("./image-rules");

// Görseller testte sharp ile üretilir (sentetik); repoya dosya eklenmez.
async function solid(width: number, height: number, format: "jpeg" | "png" | "webp") {
  const img = sharp({ create: { width, height, channels: 3, background: "#3366cc" } });
  return img.toFormat(format).toBuffer();
}

/** Üstte kırmızı, altta mavi; kaydedildiği hal EXIF yön 6 (90° saat yönünde gösterilir). */
async function orientedJpegWithGps() {
  // Kayıtlı: 1080×1920, sol yarı kırmızı → gösterilen: 1920×1080, üst yarı kırmızı.
  const red = await sharp({
    create: { width: 540, height: 1920, channels: 3, background: "#ff0000" },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width: 1080, height: 1920, channels: 3, background: "#0000ff" } })
    .composite([{ input: red, left: 0, top: 0 }])
    .jpeg()
    .withExif({ IFD0: { Make: "SentetikKamera" }, IFD3: { GPSLatitudeRef: "N" } })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

describe("detectImageFormat", () => {
  it("biçimi baştaki baytlardan bulur", async () => {
    expect(detectImageFormat(await solid(4, 4, "jpeg"))).toBe("jpeg");
    expect(detectImageFormat(await solid(4, 4, "png"))).toBe("png");
    expect(detectImageFormat(await solid(4, 4, "webp"))).toBe("webp");
    expect(detectImageFormat(Buffer.from("GIF89a"))).toBeNull();
    expect(detectImageFormat(Buffer.from("<svg></svg>"))).toBeNull();
  });
});

describe("processImage · galeri (AC-1.2.1-03)", () => {
  it("uzun kenarı 2000 px'e küçültür, biçimi korur", async () => {
    const result = await processImage(await solid(3000, 1500, "png"), "gallery", null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toMatchObject({
      width: 2000,
      height: 1000,
      format: "png",
      extension: "png",
    });
    expect((await sharp(result.data.buffer).metadata()).format).toBe("png");
  });

  it("paletli PNG’yi Storage sınırı içinde yeniden kodlar", async () => {
    const width = 1950;
    const height = 1950;
    const pixels = Buffer.alloc(width * height * 3);
    let seed = 0x12345678;

    for (let offset = 0; offset < pixels.length; offset += 3) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const color = seed & 255;
      pixels[offset] = color;
      pixels[offset + 1] = (color * 73) & 255;
      pixels[offset + 2] = (color * 143) & 255;
    }

    const input = await sharp(pixels, { raw: { width, height, channels: 3 } })
      .png({ palette: true, dither: 0, compressionLevel: 9 })
      .toBuffer();
    expect(input.byteLength).toBeLessThanOrEqual(MAX_IMAGE_BYTES);
    expect((await sharp(input).metadata()).isPalette).toBe(true);

    const result = await processImage(input, "gallery", null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.buffer.byteLength).toBeLessThanOrEqual(5 * 1024 * 1024);
    expect((await sharp(result.data.buffer).metadata()).isPalette).toBe(true);
  });

  it("küçük görseli büyütmez", async () => {
    const result = await processImage(await solid(800, 600, "webp"), "gallery", null);
    expect(result.ok && [result.data.width, result.data.height]).toEqual([800, 600]);
    expect(result.ok && result.data.contentType).toBe("image/webp");
  });

  it("EXIF'i (kamera, konum) temizler ve yönü görüntüye uygular", async () => {
    const input = await orientedJpegWithGps();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const result = await processImage(input, "gallery", null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.data.buffer).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect([result.data.width, result.data.height]).toEqual([1920, 1080]);
    expect(result.data.extension).toBe("jpg");
  });
});

describe("processImage · kapak (AC-1.2.1-02)", () => {
  it("seçilen 16:9 alanı kırpar; koordinatlar EXIF yönü uygulanmış görsele göredir", async () => {
    const input = await orientedJpegWithGps(); // gösterilen 1920×1080, üst yarı kırmızı
    const result = await processImage(input, "cover", { x: 0, y: 0, width: 1280, height: 720 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect([result.data.width, result.data.height]).toEqual([1280, 720]);
    const { data } = await sharp(result.data.buffer).raw().toBuffer({ resolveWithObject: true });
    const [r, g, b] = data; // sol üst piksel kırmızı olmalı
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(60);
    expect(b).toBeLessThan(60);
  });

  it("kırpılan alan 2000 px'ten genişse küçültür", async () => {
    const result = await processImage(await solid(3200, 1800, "jpeg"), "cover", {
      x: 0,
      y: 0,
      width: 3200,
      height: 1800,
    });
    expect(result.ok && [result.data.width, result.data.height]).toEqual([2000, 1125]);
  });

  it("düşük çözünürlüklü kapağı reddeder", async () => {
    const result = await processImage(await solid(1000, 563, "png"), "cover", {
      x: 0,
      y: 0,
      width: 1000,
      height: 562,
    });
    expect(result).toEqual({ ok: false, error: IMAGE_MESSAGES.coverTooSmall });
  });

  it("16:9 olmayan ya da görselin dışına taşan alanı reddeder", async () => {
    const input = await solid(1920, 1080, "jpeg");
    expect(await processImage(input, "cover", { x: 0, y: 0, width: 1440, height: 1080 })).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.coverAspect,
    });
    expect(await processImage(input, "cover", { x: 700, y: 0, width: 1280, height: 720 })).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.cropOutside,
    });
  });

  it("kırpma alanı yoksa reddeder", async () => {
    expect(await processImage(await solid(1920, 1080, "jpeg"), "cover", null)).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.cropMissing,
    });
  });
});

describe("processImage · reddedilen içerik", () => {
  it("4 MB'tan büyük girdiyi açmadan reddeder", async () => {
    const big = Buffer.alloc(MAX_IMAGE_BYTES + 1);
    expect(await processImage(big, "gallery", null)).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.tooLarge,
    });
  });

  it("görsel olmayan dosyayı reddeder", async () => {
    expect(await processImage(Buffer.from("merhaba"), "gallery", null)).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.invalidType,
    });
  });

  it("başı JPEG gibi görünüp içi bozuk dosyayı reddeder", async () => {
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from("bozuk içerik")]);
    expect(await processImage(fake, "gallery", null)).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.invalidImage,
    });
  });

  it("GIF gibi kabul edilmeyen bir görsel biçimini reddeder", async () => {
    const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } })
      .gif()
      .toBuffer();
    expect(await processImage(gif, "gallery", null)).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.invalidType,
    });
  });
});
