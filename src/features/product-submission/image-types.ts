/**
 * Görsel türü: `product_images.kind` (divizyon-veri · `product_images_kind_check`). Logo (T-156)
 * isteğe bağlıdır; ikon olarak kapağın yerine geçer.
 */
export type ImageKind = "cover" | "gallery" | "logo";

export type { CropArea, ImageSize } from "@/shared/images/types";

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
