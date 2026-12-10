/** Görsel türü: `product_images.kind` (divizyon-veri · `product_images_kind_check`). */
export type ImageKind = "cover" | "gallery";

/** Kapak için seçilen 16:9 alan; orijinal görselin (EXIF yönü uygulanmış) pikselleriyle. */
export type CropArea = { x: number; y: number; width: number; height: number };

/** Görselin piksel boyutu. */
export type ImageSize = { width: number; height: number };

/**
 * Ekranda gösterilen görsel. `url` kısa ömürlü imzalı URL'dir (ADR v8 §4.3); üretilemezse `null`
 * (görsel kayıtlı ama önizleme gösterilemez).
 */
export type ProductImageView = {
  id: string;
  kind: ImageKind;
  position: number;
  url: string | null;
};

/**
 * Route handler'ın JSON yanıtı. Hata mesajı Türkçe ve kullanıcıya gösterilebilir.
 * `revision`: yalnızca yayındaki üründe (T-008); görsel taslak revizyona eklendi, yeni sürüm budur.
 */
export type ImageUploadResponse =
  | {
      ok: true;
      image: ProductImageView;
      revision?: { id: string; updated_at: string; hasChanges: boolean };
      refreshRequired?: boolean;
    }
  | { ok: false; error: string };
