"use client";

import { ImageCropSelector, max_zoom_for, to_crop_area } from "@/shared/images/ImageCropSelector";
import { COVER_CROP_RULE } from "../image-rules";
import type { CropArea, ImageSize } from "../image-types";

/** Ürün kapağı için 16:9 alan seçimi (AC-1.2.1-02); ortak kırpma bileşenine kapak kuralını verir. */
export function CoverCropSelector({
  src,
  onChange,
}: {
  /** Seçilen dosyanın object URL'i. */
  src: string;
  /** Alan her değiştiğinde (sürükleme/yakınlaştırma bitince) çağrılır. */
  onChange: (area: CropArea, image: ImageSize) => void;
}) {
  return (
    <ImageCropSelector
      src={src}
      rule={COVER_CROP_RULE}
      help="Alanı sürükleyerek kapakta görünecek 16:9 bölümü seçin."
      test_id="cover-cropper"
      onChange={onChange}
    />
  );
}

export function maxZoomFor(image: ImageSize): number {
  return max_zoom_for(COVER_CROP_RULE, image);
}

export { to_crop_area as toCropArea };
