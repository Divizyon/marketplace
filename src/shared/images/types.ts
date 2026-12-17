/** Görselden seçilen alan; orijinal görselin (EXIF yönü uygulanmış) pikselleriyle. */
export type CropArea = { x: number; y: number; width: number; height: number };

/** Görselin piksel boyutu. */
export type ImageSize = { width: number; height: number };

/** Belirli oranda kırpılan görselin kuralı (ürün kapağı, ekip logosu, ekip kapağı). */
export type CropRule = {
  aspect: ImageSize;
  min_size: ImageSize;
  messages: { too_small: string; aspect: string; missing: string };
};
