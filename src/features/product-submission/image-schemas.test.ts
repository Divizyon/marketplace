import { describe, expect, it } from "vitest";
import { appendCrop, IMAGE_UPLOAD_FIELDS, parseImageUpload } from "./image-schemas";

function form(fields: Record<string, string>, file: File | null = new File(["x"], "a.png")) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append(IMAGE_UPLOAD_FIELDS.file, file);
  return fd;
}

const CROP = { crop_x: "10", crop_y: "20", crop_width: "1280", crop_height: "720" };

describe("parseImageUpload", () => {
  it("galeri: dosya yeterli, kırpma alanı yok sayılır", () => {
    const result = parseImageUpload(form({ kind: "gallery", ...CROP }));
    expect(result.ok && result.data.crop).toBeNull();
    expect(result.ok && result.data.kind).toBe("gallery");
  });

  it("kapak: kırpma alanını okur", () => {
    const result = parseImageUpload(form({ kind: "cover", ...CROP }));
    expect(result.ok && result.data.crop).toEqual({ x: 10, y: 20, width: 1280, height: 720 });
  });

  it("kapakta kırpma alanı eksik ya da geçersizse reddeder", () => {
    expect(parseImageUpload(form({ kind: "cover" })).ok).toBe(false);
    expect(parseImageUpload(form({ kind: "cover", ...CROP, crop_x: "-1" })).ok).toBe(false);
    expect(parseImageUpload(form({ kind: "cover", ...CROP, crop_y: "1.5" })).ok).toBe(false);
    expect(parseImageUpload(form({ kind: "cover", ...CROP, crop_width: "0" })).ok).toBe(false);
    expect(parseImageUpload(form({ kind: "cover", ...CROP, crop_height: "9999999" })).ok).toBe(
      false,
    );
  });

  it("bilinmeyen türü ve eksik/boş dosyayı reddeder", () => {
    expect(parseImageUpload(form({ kind: "logo" })).ok).toBe(false);
    expect(parseImageUpload(form({ kind: "gallery" }, null)).ok).toBe(false);
    expect(parseImageUpload(form({ kind: "gallery" }, new File([], "bos.png"))).ok).toBe(false);
  });

  it("appendCrop ile yazılan alanı geri okur (yuvarlayarak)", () => {
    const fd = form({ kind: "cover" });
    appendCrop(fd, { x: 10.4, y: 0.6, width: 1280.2, height: 719.8 });
    const result = parseImageUpload(fd);
    expect(result.ok && result.data.crop).toEqual({ x: 10, y: 1, width: 1280, height: 720 });
  });
});
