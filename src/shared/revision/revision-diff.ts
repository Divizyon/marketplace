import { normalizeText } from "@/shared/text";
import {
  REVISION_COVER_POSITION,
  REVISION_FIELDS,
  revisionFieldKind,
  type RevisionChanges,
  type RevisionField,
  type RevisionImage,
  type RevisionLink,
  type RevisionValues,
} from "./revision-fields";
import { sortRevisionLinks } from "./revision-links-schema";

export type RevisionDiff = {
  /** Yalnızca değişen anahtarlar, düzenlenmiş (normalleştirilmiş) değerleriyle. */
  changes: RevisionChanges;
  /** Değişen anahtarlar, REVISION_FIELDS sırasıyla. */
  changed_fields: RevisionField[];
};

/** Kaydedilen biçimle aynı kural (features/product-submission/schemas.ts): satır sonu, NFC, kırpma; boş metin null. */
function normalizeNullable(value: string | null): string | null {
  if (value === null) return null;
  const text = normalizeText(value);
  return text.length ? text : null;
}

/** Etiket kodları: normalleştirilmiş, boşlar atılmış, tekrarsız; ilk görülme sırası korunur. */
function normalizeCodes(values: readonly string[]): string[] {
  return [...new Set(values.map(normalizeText).filter(Boolean))];
}

function sameCodes(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(a);
  return a.length === b.length && b.every((code) => set.has(code));
}

/**
 * Görsel listesinin kanonik biçimi: kapak önce, galeri sırasıyla ve 1'den ardışık, logo en sonda. Karşılaştırma ve
 * kayıt bu biçimle yapılır; yalnızca sıra numarası boşluğu farkı değişiklik sayılmaz.
 */
export function normalizeRevisionImages(images: readonly RevisionImage[]): RevisionImage[] {
  const cover = images
    .filter((i) => i.kind === "cover")
    .map((i) => ({ ...i, position: REVISION_COVER_POSITION }));
  const gallery = images
    .filter((i) => i.kind === "gallery")
    .sort((a, b) => a.position - b.position)
    .map((i, index) => ({ ...i, position: index + 1 }));
  const logo = images
    .filter((i) => i.kind === "logo")
    .map((i) => ({ ...i, position: REVISION_COVER_POSITION }));
  return [...cover, ...gallery, ...logo];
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

/**
 * Bağlantı listesinin kanonik biçimi: metinler kaydedilen biçimde (kırpılmış, NFC), `LINK_TYPES`
 * sırasıyla. Karşılaştırma ve kayıt bu biçimle yapılır.
 */
export function normalizeRevisionLinks(links: readonly RevisionLink[]): RevisionLink[] {
  return sortRevisionLinks(
    links.map((link) => ({
      link_type: link.link_type,
      title: normalizeText(link.title),
      url: normalizeText(link.url),
    })),
  );
}

/** İki liste aynı türlerde aynı başlık ve adresi mi içeriyor? Sıra farkı değişiklik sayılmaz. */
export function sameRevisionLinks(a: readonly RevisionLink[], b: readonly RevisionLink[]): boolean {
  const x = normalizeRevisionLinks(a);
  const y = normalizeRevisionLinks(b);
  return (
    x.length === y.length &&
    x.every(
      (link, i) =>
        link.link_type === y[i].link_type && link.title === y[i].title && link.url === y[i].url,
    )
  );
}

/**
 * Yayındaki değerlerle düzenlenmiş değerleri karşılaştırır (saf fonksiyon). Metinler kaydedilen
 * biçimde karşılaştırılır: yalnızca boşluk, satır sonu ya da Unicode biçimi farkı değişiklik sayılmaz.
 * Teknoloji etiketleri sırasızdır. Görsel ve bağlantı listeleri kanonik biçimde karşılaştırılır ve
 * öyle yazılır.
 */
export function diffRevision(published: RevisionValues, edited: RevisionValues): RevisionDiff {
  const changes: Record<string, unknown> = {};
  const changed_fields: RevisionField[] = [];

  for (const field of REVISION_FIELDS) {
    const kind = revisionFieldKind(field);
    if (kind === "links") {
      const before = published[field] as RevisionLink[];
      const after = edited[field] as RevisionLink[];
      if (sameRevisionLinks(before, after)) continue;
      changes[field] = normalizeRevisionLinks(after);
    } else if (kind === "images") {
      const before = published[field] as RevisionImage[];
      const after = edited[field] as RevisionImage[];
      if (sameRevisionImages(before, after)) continue;
      changes[field] = normalizeRevisionImages(after);
    } else if (kind === "codes") {
      const before = normalizeCodes(published[field] as string[]);
      const after = normalizeCodes(edited[field] as string[]);
      if (sameCodes(before, after)) continue;
      changes[field] = after;
    } else if (kind === "id") {
      const before = (published[field] as number | null) ?? null;
      const after = (edited[field] as number | null) ?? null;
      if (before === after) continue;
      changes[field] = after;
    } else {
      const before = normalizeNullable(published[field] as string | null);
      const after = normalizeNullable(edited[field] as string | null);
      if (before === after) continue;
      changes[field] = after;
    }
    changed_fields.push(field);
  }

  return { changes: changes as RevisionChanges, changed_fields };
}
