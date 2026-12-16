import "server-only";
import { process_image, type ProcessImageResult } from "@/shared/images/processing";
import { COVER_CROP_RULE } from "./image-rules";
import type { CropArea, ImageKind } from "./image-types";

export { detect_image_format as detectImageFormat } from "@/shared/images/processing";

/** Ürün görseli işleme (AC-1.2.1-02, 03 · B-14): kapak 16:9 kırpılır, galeri kırpılmaz. */
export function processImage(
  input: Buffer,
  kind: ImageKind,
  crop: CropArea | null,
): Promise<ProcessImageResult> {
  return process_image(input, kind === "cover" ? { rule: COVER_CROP_RULE, crop } : null);
}
