/**
 * Yayındaki ürün güncellemesi (revizyon) için ad kümesi ve değer tipleri (T-006, Tech Lead kararları 5 Ara).
 * Ürün ekibi (düzenleme) ve Program Ekibi (inceleme, karşılaştırma) aynı kümeyi kullanır (T-058).
 *
 * `products`, `product_images` ve `product_links` her zaman YAYINDAKİ sürümü tutar. Güncelleme
 * `product_revisions` satırında, `changes` jsonb içinde bekler; ürün başına tek açık (draft/pending)
 * revizyon olur.
 *
 * TEK KAYNAK: `changes` anahtarları, `changed_fields` ve `rejected_fields` aynı ad kümesini kullanır.
 * `products` alanları için ad, kolon adıdır. SQL tarafı (`apply_product_revision`) ve T-021 bu
 * kümeyi aynen kullanır; bir anahtar eklenir ya da değişirse oralar da güncellenmelidir.
 *
 * Kümede OLMAYANLAR:
 *  - `slug`: yayındaki üründe salt okunur (PO kararı bekliyor). Değişebilir hale gelirse buraya
 *    eklenmeden önce eski adreslerin yönlendirmesi kararlaştırılmalı.
 *  - `maturity`: incelemesiz, anında yansır (AGENTS.md · Ürün kuralları); revizyona girmez.
 *  - Ürün ekibi üyeleri: incelemesiz, anında yansır.
 *  - `links`: SONRAKİ ADIM. Ad ayrıldı (`REVISION_FIELDS_NEXT_STEP`), henüz revizyona girmez.
 *
 * `images` (T-008 · AC-1.2.1-07, Tech Lead onayı 9 Ara): önerilen TAM görsel listesi
 * (divizyon-veri · docs/marketplace-gorsel-revizyon.md). Sırası `marketplace.revision_fields()` ile
 * aynıdır: en sonda.
 */

/**
 * Anahtar → değer türü. Sıra, `changed_fields`'ın ve ekrandaki listelerin sırasıdır.
 *  - `text`: kırpılmış, NFC metin ya da `null` (boş = null)
 *  - `uuid`: kayıt kimliği ya da `null`
 *  - `codes`: sözlük kodları listesi; sırasız, tekrarsız
 *  - `images`: görsel listesi (`RevisionImage[]`); kapak önce, galeri sıralı
 */
const REVISION_FIELD_KINDS = {
  name: "text",
  summary: "text",
  description: "text",
  category: "text", // categories.code
  platform: "text", // platforms.code
  source: "text", // sources.code
  partner_id: "uuid", // partners.id
  support_email: "text",
  video_url: "text", // biçim doğrulaması T-009'da
  technologies: "codes", // technologies.code[] → product_technologies
  images: "images", // product_images; önerilen tam liste
} as const;

export type RevisionFieldKind = (typeof REVISION_FIELD_KINDS)[keyof typeof REVISION_FIELD_KINDS];

export type RevisionField = keyof typeof REVISION_FIELD_KINDS;

/** Revizyona giren anahtarlar, sıralı. */
export const REVISION_FIELDS = Object.keys(REVISION_FIELD_KINDS) as RevisionField[];

export function revisionFieldKind(field: RevisionField): RevisionFieldKind {
  return REVISION_FIELD_KINDS[field];
}

/**
 * Sonraki adım: bağlantı revizyonu. Ad ayrıldı; henüz kullanılmaz.
 * TODO(T-009): biçim belirlenince REVISION_FIELDS'e taşınır; apply_product_revision ve
 * RejectionNotice etiket haritası da güncellenir.
 */
export const REVISION_FIELDS_NEXT_STEP = ["links"] as const;

export type RevisionFieldNextStep = (typeof REVISION_FIELDS_NEXT_STEP)[number];

/** Kapak sırası her zaman 0; galeri 1'den başlar (divizyon-veri · `check_revision_images`). */
export const REVISION_COVER_POSITION = 0;

/**
 * Revizyon listesindeki bir görsel: `storage_key` dosyanın Storage yoludur
 * (`<product_id>/<uuid>.<uzantı>`). İmzalı URL ve satır id listede tutulmaz.
 */
export type RevisionImage = { storage_key: string; kind: "cover" | "gallery"; position: number };

type ValueOf<K extends RevisionFieldKind> = K extends "codes"
  ? string[]
  : K extends "images"
    ? RevisionImage[]
    : string | null;

/** Revizyona giren alanların tam değer kümesi (yayındaki ya da düzenlenmiş sürüm). */
export type RevisionValues = {
  [F in RevisionField]: ValueOf<(typeof REVISION_FIELD_KINDS)[F]>;
};

/** `changes` jsonb biçimi. Olmayan anahtar "değişmedi" demektir; onayda yalnızca gelen anahtarlar yazılır. */
export type RevisionChanges = Partial<RevisionValues>;
