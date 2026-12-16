import type { CropArea } from "./types";

/** Kırpma alanının FormData adları; istemci ve sunucu aynı adları kullanır. */
export const CROP_FIELDS = {
  cropX: "crop_x",
  cropY: "crop_y",
  cropWidth: "crop_width",
  cropHeight: "crop_height",
} as const;

/** İstemci tarafı: kırpma alanını FormData'ya yazar (tam piksele yuvarlanmış olarak). */
export function append_crop(form_data: FormData, crop: CropArea): void {
  form_data.append(CROP_FIELDS.cropX, String(Math.round(crop.x)));
  form_data.append(CROP_FIELDS.cropY, String(Math.round(crop.y)));
  form_data.append(CROP_FIELDS.cropWidth, String(Math.round(crop.width)));
  form_data.append(CROP_FIELDS.cropHeight, String(Math.round(crop.height)));
}

/** Sunucu tarafı: kırpma alanını okur; eksik ya da geçersizse `null`. */
export function read_crop(form_data: FormData): CropArea | null {
  const x = read_non_negative_int(form_data, CROP_FIELDS.cropX);
  const y = read_non_negative_int(form_data, CROP_FIELDS.cropY);
  const width = read_non_negative_int(form_data, CROP_FIELDS.cropWidth);
  const height = read_non_negative_int(form_data, CROP_FIELDS.cropHeight);
  if (x === null || y === null || width === null || height === null) return null;
  if (width === 0 || height === 0) return null;
  return { x, y, width, height };
}

/** Yalnızca rakamlardan oluşan, makul büyüklükte bir tam sayı; aksi halde `null`. */
function read_non_negative_int(form_data: FormData, name: string): number | null {
  const value = form_data.get(name);
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return null;
  return Number(value);
}
