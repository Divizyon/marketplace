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
import { isRevisionStorageKey } from "@/shared/revision/revision-image-schema";
import { normalizeRevisionImages, sameRevisionImages } from "@/shared/revision/revision-diff";
import {
  REVISION_FIELDS,
  type RevisionChanges,
  type RevisionField,
  type RevisionImage,
} from "@/shared/revision/revision-fields";
import { COVER_POSITION, GALLERY_LIMITS, IMAGE_MESSAGES, LOGO_POSITION } from "./image-rules";
import type { ImageKind } from "./image-types";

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

/** Listeye yeni dosya ekler: kapak ya da logo yoksa o tür, galeride en sona. */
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
  if (kind === "logo" && current.some((i) => i.kind === "logo")) {
    return { ok: false, error: IMAGE_MESSAGES.logoExists };
  }
  if (kind === "gallery" && gallery.length >= GALLERY_LIMITS.max) {
    return { ok: false, error: IMAGE_MESSAGES.galleryFull };
  }
  const position =
    kind === "cover" ? COVER_POSITION : kind === "logo" ? LOGO_POSITION : gallery.length + 1;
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
    ...current.filter((i) => i.kind === "logo"),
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
