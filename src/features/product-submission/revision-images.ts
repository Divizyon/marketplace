/**
 * Yayındaki üründe görsel revizyonu (T-008 · AC-1.2.1-07, ADR v8 §4.4). Saf modül: sunucu ve
 * istemci aynı kuralları kullanır.
 *
 * Sözleşme (divizyon-veri · docs/marketplace-gorsel-revizyon.md):
 *  - `changes.images` ürünün önerilen TAM görsel listesidir: `[{ storage_key, kind, position }]`.
 *    Korunan dosyalar da listededir; imzalı URL ve satır id gönderilmez. Anahtar yoksa görseller
 *    değişmez, `null` geçersizdir.
 *  - Taslakta eksik liste (`[]` dahil) kaydedilebilir; gönderim ve onayda tam 1 kapak ve 2–8 galeri.
 *  - Yeni dosya aynı bucket'a `<product_id>/<uuid>.<uzantı>` ile yüklenir; `product_images`'a satır
 *    eklenmez. Canlı liste onaya kadar değişmez.
 *
 * Ad kümesi, `RevisionImage` tipi ve liste karşılaştırması `shared/revision`'dadır (`images`
 * alanı, Tech Lead onayı 9 Ara). Bu modül ürün ekibinin düzenleme kurallarını tutar.
 */
import { normalizeRevisionImages, sameRevisionImages } from "@/shared/revision/revision-diff";
import {
  REVISION_FIELDS,
  type RevisionChanges,
  type RevisionField,
  type RevisionImage,
} from "@/shared/revision/revision-fields";
import {
  COVER_POSITION,
  GALLERY_LIMITS,
  IMAGE_MESSAGES,
  MAX_IMAGES_PER_PRODUCT,
} from "./image-rules";
import type { ImageKind } from "./image-types";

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
 * denetler). Taslak kuralı: en fazla 1 kapak ve 8 galeri, kapak sırası 0, dosya ve sıra tekrarsız.
 * Tamlık (1 kapak, 2–8 galeri) burada aranmaz: `checkImagesComplete`. Geçersizse `null`.
 */
export function parseRevisionImages(value: unknown, productId?: string): RevisionImage[] | null {
  if (!Array.isArray(value) || value.length > MAX_IMAGES_PER_PRODUCT) return null;
  const images: RevisionImage[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    const keys = Object.keys(item);
    if (keys.length !== 3) return null;
    const { storage_key, kind, position } = item as Record<string, unknown>;
    if (!isRevisionStorageKey(storage_key, productId)) return null;
    if (kind !== "cover" && kind !== "gallery") return null;
    if (typeof position !== "number" || !Number.isInteger(position)) return null;
    if (position < 0 || position > MAX_POSITION) return null;
    if (kind === "cover" && position !== COVER_POSITION) return null;
    images.push({ storage_key, kind, position });
  }
  const keys = new Set(images.map((i) => i.storage_key));
  const slots = new Set(images.map((i) => `${i.kind}:${i.position}`));
  if (keys.size !== images.length || slots.size !== images.length) return null;
  const covers = images.filter((i) => i.kind === "cover").length;
  if (covers > 1 || images.length - covers > GALLERY_LIMITS.max) return null;
  return images;
}

/** Ekranda düzenlenen liste: açık taslaktaki öneri, yoksa yayındaki liste. */
export function currentRevisionImages(
  published: readonly RevisionImage[],
  changes: RevisionChanges | null | undefined,
): RevisionImage[] {
  return normalizeRevisionImages(changes?.images ?? published);
}

/**
 * Kaydedilecek `changes`: önceki taslak `changes`'in görsel dışı anahtarları korunur, `images`
 * önerilen listeyle değiştirilir. Liste yayındakiyle aynıysa `images` anahtarı çıkarılır.
 * `changed_fields` DB'nin sırasıyla (REVISION_FIELDS).
 */
export function withRevisionImages(
  base: RevisionChanges,
  published: readonly RevisionImage[],
  proposed: readonly RevisionImage[],
): { changes: RevisionChanges; changed_fields: RevisionField[] } {
  const changes: RevisionChanges = { ...base };
  if (sameRevisionImages(published, proposed)) delete changes.images;
  else changes.images = normalizeRevisionImages(proposed);
  return { changes, changed_fields: changedFieldsOf(changes) };
}

export function changedFieldsOf(changes: RevisionChanges): RevisionField[] {
  return REVISION_FIELDS.filter((field) => Object.hasOwn(changes, field));
}

export type RevisionImageEdit =
  { ok: true; images: RevisionImage[] } | { ok: false; error: string };

/** Listeye yeni dosya ekler: kapak yoksa kapak, galeride en sona. */
export function addRevisionImage(
  images: readonly RevisionImage[],
  kind: ImageKind,
  storageKey: string,
): RevisionImageEdit {
  const current = normalizeRevisionImages(images);
  const gallery = current.filter((i) => i.kind === "gallery");
  if (kind === "cover" && current.some((i) => i.kind === "cover")) {
    return { ok: false, error: IMAGE_MESSAGES.coverExists };
  }
  if (kind === "gallery" && gallery.length >= GALLERY_LIMITS.max) {
    return { ok: false, error: IMAGE_MESSAGES.galleryFull };
  }
  const position = kind === "cover" ? COVER_POSITION : gallery.length + 1;
  return {
    ok: true,
    images: normalizeRevisionImages([...current, { storage_key: storageKey, kind, position }]),
  };
}

/** Dosyayı listeden çıkarır; listede yoksa liste aynen döner (mükerrer tıklama). */
export function removeRevisionImage(
  images: readonly RevisionImage[],
  storageKey: string,
): RevisionImage[] {
  return normalizeRevisionImages(images.filter((i) => i.storage_key !== storageKey));
}

/**
 * Galeri sırasını uygular. `orderedKeys` galerideki dosyaların tamamı olmalı; küme farklıysa
 * (başka oturumda ekleme/çıkarma) `null`.
 */
export function reorderRevisionGallery(
  images: readonly RevisionImage[],
  orderedKeys: readonly string[],
): RevisionImage[] | null {
  const current = normalizeRevisionImages(images);
  const gallery = current.filter((i) => i.kind === "gallery");
  const byKey = new Map(gallery.map((i) => [i.storage_key, i]));
  if (orderedKeys.length !== gallery.length || new Set(orderedKeys).size !== orderedKeys.length) {
    return null;
  }
  if (!orderedKeys.every((key) => byKey.has(key))) return null;
  return [
    ...current.filter((i) => i.kind === "cover"),
    ...orderedKeys.map((key, index) => ({ ...byKey.get(key)!, position: index + 1 })),
  ];
}

/**
 * Galeri sırası isteği: dosya yolları, yeni sırayla. 1–8 eleman, geçerli yol, tekrarsız. Kümenin
 * güncel galeriyle aynı olduğu `reorderRevisionGallery`'de denetlenir.
 */
export function parseRevisionGalleryOrder(value: unknown, productId: string): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > GALLERY_LIMITS.max) return null;
  if (!value.every((key) => isRevisionStorageKey(key, productId))) return null;
  if (new Set(value).size !== value.length) return null;
  return [...(value as string[])];
}
