import { GALLERY_LIMITS } from "@/shared/product-rules/images";
import { REVISION_COVER_POSITION, type RevisionImage } from "./revision-fields";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const STORAGE_KEY = new RegExp(`^(${UUID})/${UUID}\\.(jpg|jpeg|png|webp)$`);
const MAX_POSITION = 32767;

/** Yol `<product_id>/<uuid>.<uzantı>` biçiminde mi? `productId` verilirse klasör o ürün olmalı. */
export function isRevisionStorageKey(value: unknown, productId?: string): value is string {
  if (typeof value !== "string") return false;
  const match = STORAGE_KEY.exec(value);
  return match !== null && (productId === undefined || match[1] === productId.toLowerCase());
}

/**
 * `changes.images` değerini doğrular (çalışma anı; DB `check_revision_images` aynısını yeniden
 * denetler). Taslak kuralı: en fazla 1 kapak, 8 galeri ve 1 logo (T-156); kapak ve logo sırası 0,
 * dosya ve sıra tekrarsız. Logo 9 görsel sınırına sayılmaz.
 * Tamlık (1 kapak, 2–8 galeri) burada aranmaz: `checkImagesComplete`. Geçersizse `null`.
 */
export function parseRevisionImages(value: unknown, productId?: string): RevisionImage[] | null {
  if (!Array.isArray(value) || value.length > GALLERY_LIMITS.max + 2) return null;
  const images: RevisionImage[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    const keys = Object.keys(item);
    if (keys.length !== 3) return null;
    const { storage_key, kind, position } = item as Record<string, unknown>;
    if (!isRevisionStorageKey(storage_key, productId)) return null;
    if (kind !== "cover" && kind !== "gallery" && kind !== "logo") return null;
    if (typeof position !== "number" || !Number.isInteger(position)) return null;
    if (position < 0 || position > MAX_POSITION) return null;
    if (kind !== "gallery" && position !== REVISION_COVER_POSITION) return null;
    images.push({ storage_key, kind, position });
  }
  const keys = new Set(images.map((i) => i.storage_key));
  const slots = new Set(images.map((i) => `${i.kind}:${i.position}`));
  if (keys.size !== images.length || slots.size !== images.length) return null;
  const covers = images.filter((i) => i.kind === "cover").length;
  const logos = images.filter((i) => i.kind === "logo").length;
  if (covers > 1 || logos > 1 || images.length - covers - logos > GALLERY_LIMITS.max) return null;
  return images;
}
