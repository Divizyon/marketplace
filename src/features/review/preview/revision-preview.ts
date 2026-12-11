import { parseRevisionImages } from "@/shared/revision/revision-image-schema";
import { parseRevisionLinks } from "@/shared/revision/revision-links-schema";
import { diffRevision } from "@/shared/revision/revision-diff";
import {
  REVISION_FIELDS,
  isRevisionIdValue,
  revisionFieldKind,
  type RevisionChanges,
  type RevisionField,
  type RevisionValues,
} from "@/shared/revision/revision-fields";

/**
 * Ürün sayfasında görünmeyen revizyon alanları. `platform`, `source`, `sprint_id`, `partner_id` ve
 * `technologies` yalnızca etiketleri varsa çizilir (#81, #102); etiket yoksa (alan boşaltıldı ya da
 * okunamadı) değişiklikleri sayfada görünmez. Görsel bölümü de yalnızca imzalı URL'si olan görsel
 * varsa çizilir: hiçbiri imzalanamadıysa `images` değişikliği sayfada (rozetiyle birlikte) görünmez.
 */
export function fieldsNotOnPage(page: {
  platform_labels: readonly string[];
  source_label: string | null;
  sprint_name: string | null;
  partner_name: string | null;
  technology_labels: readonly string[];
  has_visible_images: boolean;
}): RevisionField[] {
  return [
    ...(page.platform_labels.length > 0 ? [] : (["platforms"] as const)),
    ...(page.source_label ? [] : (["source"] as const)),
    ...(page.sprint_name ? [] : (["sprint_id"] as const)),
    ...(page.partner_name ? [] : (["partner_id"] as const)),
    ...(page.technology_labels.length > 0 ? [] : (["technologies"] as const)),
    ...(page.has_visible_images ? [] : (["images"] as const)),
  ];
}

export type RevisionPreview = {
  /** Onaydan sonra ziyaretçinin göreceği değerler: yayındaki sürüm + revizyondaki değişiklikler. */
  edited: RevisionValues;
  /** `diffRevision` sonucu; `ProductDetail.highlightedFields`'a verilir (REVISION_FIELDS anahtarları). */
  changed_fields: RevisionField[];
  /** Okunamayan ya da tanınmayan `changes` anahtarları; atlanır ve loglanır. */
  ignored_keys: string[];
};

function isRevisionField(key: string): key is RevisionField {
  return (REVISION_FIELDS as readonly string[]).includes(key);
}

function isValidValue(field: RevisionField, value: unknown): boolean {
  if (revisionFieldKind(field) === "codes") {
    return Array.isArray(value) && value.every((code) => typeof code === "string");
  }
  if (revisionFieldKind(field) === "id") return isRevisionIdValue(value);
  return value === null || typeof value === "string";
}

/**
 * `product_revisions.changes` jsonb'si çalışma anında ayrıştırılır: üretilen tipte `Json`'dur.
 * Yalnızca REVISION_FIELDS anahtarları ve türüne uyan değerler alınır. Diğerleri atlanır;
 * önizleme durmaz. `images` ve `links` kendi liste kurallarıyla (shared/revision) okunur.
 */
export function parseRevisionChanges(
  raw: unknown,
  productId?: string,
): {
  changes: RevisionChanges;
  ignored_keys: string[];
} {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { changes: {}, ignored_keys: ["changes"] };
  }

  const changes: Record<string, unknown> = {};
  const ignored_keys: string[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (key === "platform" && !("platforms" in raw)) {
      if (value === null) changes.platforms = [];
      else if (typeof value === "string") changes.platforms = [value];
      else ignored_keys.push(key);
    } else if (key === "images") {
      const images = parseRevisionImages(value, productId);
      if (images) changes.images = images;
      else ignored_keys.push(key);
    } else if (key === "links") {
      const links = parseRevisionLinks(value);
      if (links) changes.links = links;
      else ignored_keys.push(key);
    } else if (isRevisionField(key) && isValidValue(key, value)) changes[key] = value;
    else ignored_keys.push(key);
  }
  return { changes: changes as RevisionChanges, ignored_keys };
}

/**
 * Revizyon önizlemesi (AC-2.2.1-04): yayındaki değerlere revizyon değişiklikleri uygulanır, vurgu
 * listesi ortak `diffRevision` ile hesaplanır. Saf fonksiyon.
 */
export function buildRevisionPreview(
  published: RevisionValues,
  raw: unknown,
  productId?: string,
): RevisionPreview {
  const { changes, ignored_keys } = parseRevisionChanges(raw, productId);
  const edited: RevisionValues = { ...published, ...changes };
  return { edited, changed_fields: diffRevision(published, edited).changed_fields, ignored_keys };
}
