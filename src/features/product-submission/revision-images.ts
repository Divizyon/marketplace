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
 * GEÇİCİ YER: `images` henüz `shared/revision/revision-fields.ts`'teki etkin alanlarda değil
 * (`REVISION_FIELDS_NEXT_STEP`). O dosya korumalı ve ayrı onay bekliyor (Tech Lead, Soru 1). O zamana
 * kadar `images` anahtarı ve türü burada tutulur; `diffRevision` görselleri bilmez, fark bu modülde
 * hesaplanır. Taşındığında `RevisionChangeSet` → `RevisionChanges`, `RevisionChangedField` →
 * `RevisionField` olur ve fark `diffRevision`'a geçer.
 */
import {
  REVISION_FIELDS,
  type RevisionChanges,
  type RevisionField,
} from "@/shared/revision/revision-fields";
import {
  COVER_POSITION,
  GALLERY_LIMITS,
  IMAGE_MESSAGES,
  MAX_IMAGES_PER_PRODUCT,
} from "./image-rules";
import type { ImageKind } from "./image-types";

/** `changes` içindeki anahtar (divizyon-veri · `marketplace.revision_fields()`). */
export const REVISION_IMAGES_FIELD = "images" as const;

/** Revizyon listesindeki bir görsel; `storage_key` dosyanın Storage yoludur. */
export type RevisionImage = { storage_key: string; kind: ImageKind; position: number };

/** `changes` biçimi, görsellerle. Olmayan anahtar "değişmedi" demektir. */
export type RevisionChangeSet = RevisionChanges & { images?: RevisionImage[] };

/** `changed_fields` / `rejected_fields` kodu; DB sırası `revision_fields()` (images en sonda). */
export type RevisionChangedField = RevisionField | typeof REVISION_IMAGES_FIELD;

export const REVISION_CHANGED_FIELDS: readonly RevisionChangedField[] = [
  ...REVISION_FIELDS,
  REVISION_IMAGES_FIELD,
];

export function isRevisionChangedField(value: string): value is RevisionChangedField {
  return (REVISION_CHANGED_FIELDS as readonly string[]).includes(value);
}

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

/**
 * Kanonik biçim: kapak önce, galeri sırasıyla ve 1'den ardışık. Karşılaştırma ve kayıt bu biçimle
 * yapılır; yalnızca sıra numarası boşluğu farkı değişiklik sayılmaz.
 */
export function normalizeRevisionImages(images: readonly RevisionImage[]): RevisionImage[] {
  const cover = images
    .filter((i) => i.kind === "cover")
    .map((i) => ({ ...i, position: COVER_POSITION }));
  const gallery = images
    .filter((i) => i.kind === "gallery")
    .sort((a, b) => a.position - b.position)
    .map((i, index) => ({ ...i, position: index + 1 }));
  return [...cover, ...gallery];
}

/** İki liste aynı dosyaları aynı tür ve sırayla mı içeriyor? */
export function sameRevisionImages(
  a: readonly RevisionImage[],
  b: readonly RevisionImage[],
): boolean {
  const x = normalizeRevisionImages(a);
  const y = normalizeRevisionImages(b);
  return (
    x.length === y.length &&
    x.every(
      (image, i) =>
        image.storage_key === y[i].storage_key &&
        image.kind === y[i].kind &&
        image.position === y[i].position,
    )
  );
}

/** Ekranda düzenlenen liste: açık taslaktaki öneri, yoksa yayındaki liste. */
export function currentRevisionImages(
  published: readonly RevisionImage[],
  changes: RevisionChangeSet | null | undefined,
): RevisionImage[] {
  return normalizeRevisionImages(changes?.images ?? published);
}

/**
 * Kaydedilecek `changes`: önceki taslak `changes`'in görsel dışı anahtarları korunur, `images`
 * önerilen listeyle değiştirilir. Liste yayındakiyle aynıysa `images` anahtarı çıkarılır.
 * `changed_fields` DB'nin sırasıyla (REVISION_CHANGED_FIELDS).
 */
export function withRevisionImages(
  base: RevisionChangeSet,
  published: readonly RevisionImage[],
  proposed: readonly RevisionImage[],
): { changes: RevisionChangeSet; changed_fields: RevisionChangedField[] } {
  const changes: RevisionChangeSet = { ...base };
  if (sameRevisionImages(published, proposed)) delete changes.images;
  else changes.images = normalizeRevisionImages(proposed);
  return { changes, changed_fields: changedFieldsOf(changes) };
}

export function changedFieldsOf(changes: RevisionChangeSet): RevisionChangedField[] {
  return REVISION_CHANGED_FIELDS.filter((field) => Object.hasOwn(changes, field));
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
