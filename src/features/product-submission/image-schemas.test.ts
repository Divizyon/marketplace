import { describe, expect, it } from "vitest";
import {
  appendCrop,
  IMAGE_UPLOAD_FIELDS,
  parseGalleryOrder,
  parseImageUpload,
  parseRevisionVersionField,
} from "./image-schemas";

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
    expect(parseImageUpload(form({ kind: "icon", ...CROP })).ok).toBe(false);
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

describe("parseGalleryOrder (T-008)", () => {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

  it("tekrarsız uuid dizisini kabul eder", () => {
    expect(parseGalleryOrder([id(2), id(1)])).toEqual([id(2), id(1)]);
  });

  it("dizi olmayan, boş, 8'den uzun, uuid olmayan ya da tekrarlı değeri reddeder", () => {
    expect(parseGalleryOrder("x")).toBeNull();
    expect(parseGalleryOrder([])).toBeNull();
    expect(parseGalleryOrder(Array.from({ length: 9 }, (_, i) => id(i)))).toBeNull();
    expect(parseGalleryOrder([id(1), "x"])).toBeNull();
    expect(parseGalleryOrder([id(1), id(1)])).toBeNull();
  });
});

describe("parseRevisionVersionField (T-008)", () => {
  const withVersion = (value?: string) => {
    const fd = new FormData();
    if (value !== undefined) fd.set("revision_updated_at", value);
    return fd;
  };

  it("alan yoksa ya da boşsa null, geçerli zamanda değer, geçersizde undefined", () => {
    expect(parseRevisionVersionField(withVersion())).toBeNull();
    expect(parseRevisionVersionField(withVersion(""))).toBeNull();
    expect(parseRevisionVersionField(withVersion("2026-12-09T10:00:00.123456+00:00"))).toBe(
      "2026-12-09T10:00:00.123456+00:00",
    );
    expect(parseRevisionVersionField(withVersion("dün"))).toBeUndefined();
    expect(parseRevisionVersionField(withVersion("1"))).toBeUndefined();
  });
});

describe("parseImageUpload · logo (T-156)", () => {
  it("logo kırpma alanını okur, alan yoksa reddeder", () => {
    const result = parseImageUpload(form({ kind: "logo", ...CROP }));
    expect(result.ok && result.data.kind).toBe("logo");
    expect(result.ok && result.data.crop).toEqual({ x: 10, y: 20, width: 1280, height: 720 });
    expect(parseImageUpload(form({ kind: "logo" })).ok).toBe(false);
  });
});
