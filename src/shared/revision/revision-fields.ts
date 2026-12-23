import type { LinkType } from "@/shared/product-rules/links";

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
 *
 * `images` (T-008 · AC-1.2.1-07, Tech Lead onayı 9 Ara): önerilen TAM görsel listesi
 * (divizyon-veri · docs/marketplace-gorsel-revizyon.md). Sırası `marketplace.revision_fields()` ile
 * aynıdır.
 *
 * `links` (T-009 · AC-1.2.2-06): önerilen TAM bağlantı listesi (`RevisionLink[]`), her türden en
 * fazla 1, kanonik sıra `LINK_TYPES`. Kontrol sonucu (`check_status`) listede tutulmaz: revizyon
 * bağlantıları gönderimde ve onayda yeniden kontrol edilir (B-15). Sırası `revision_fields()` ile
 * aynıdır: en sonda (divizyon-veri sözleşmesi bekleniyor).
 */

/**
 * Anahtar → değer türü. Sıra, `changed_fields`'ın ve ekrandaki listelerin sırasıdır.
 *  - `text`: kırpılmış, NFC metin ya da `null` (boş = null)
 *  - `uuid`: kayıt kimliği ya da `null`
 *  - `id`: bigint kayıt kimliği (`number`) ya da `null`
 *  - `codes`: sözlük kodları listesi; sırasız, tekrarsız
 *  - `images`: görsel listesi (`RevisionImage[]`); kapak önce, galeri sıralı, varsa logo en sonda
 *  - `links`: bağlantı listesi (`RevisionLink[]`); `LINK_TYPES` sırasıyla, tür başına en fazla 1
 */
const REVISION_FIELD_KINDS = {
  name: "text",
  summary: "text",
  description: "text",
  category: "text", // categories.code
  platforms: "codes", // platforms.code[] → product_platforms (T-001)
  source: "text", // sources.code
  // ortak.sprints.id; kaynak 'sprint_case' değilse null (T-001 · divizyon-veri #189, 072000).
  // Sıra revision_fields() ile aynı: source ile partner_id arasında.
  sprint_id: "id",
  partner_id: "uuid", // partners.id
  support_email: "text",
  video_url: "text", // YouTube ya da Loom; biçim `shared/product-rules/links` · parseVideoUrl
  technologies: "codes", // technologies.code[] → product_technologies
  images: "images", // product_images; önerilen tam liste
  links: "links", // product_links; önerilen tam liste
} as const;

export type RevisionFieldKind = (typeof REVISION_FIELD_KINDS)[keyof typeof REVISION_FIELD_KINDS];

export type RevisionField = keyof typeof REVISION_FIELD_KINDS;

/** Revizyona giren anahtarlar, sıralı. */
export const REVISION_FIELDS = Object.keys(REVISION_FIELD_KINDS) as RevisionField[];

export function revisionFieldKind(field: RevisionField): RevisionFieldKind {
  return REVISION_FIELD_KINDS[field];
}

/** Kapak ve logo sırası her zaman 0; galeri 1'den başlar (divizyon-veri · `check_revision_images`). */
export const REVISION_COVER_POSITION = 0;

/**
 * Revizyon listesindeki bir görsel: `storage_key` dosyanın Storage yoludur
 * (`<product_id>/<uuid>.<uzantı>`). İmzalı URL ve satır id listede tutulmaz.
 */
export type RevisionImage = {
  storage_key: string;
  kind: "cover" | "gallery" | "logo";
  position: number;
};

/**
 * Revizyon listesindeki bir bağlantı: `product_links` satırının düzenlenen alanları. Kontrol sonucu
 * ve zamanı listede tutulmaz (yukarıdaki not).
 */
export type RevisionLink = { link_type: LinkType; title: string; url: string };

type ValueOf<K extends RevisionFieldKind> = K extends "codes"
  ? string[]
  : K extends "images"
    ? RevisionImage[]
    : K extends "links"
      ? RevisionLink[]
      : K extends "id"
        ? number | null
        : string | null;

/** Revizyona giren alanların tam değer kümesi (yayındaki ya da düzenlenmiş sürüm). */
export type RevisionValues = {
  [F in RevisionField]: ValueOf<(typeof REVISION_FIELD_KINDS)[F]>;
};

/** `id` türü değeri: pozitif tam sayı ya da `null` (DB `check_revision_changes` ile aynı kural). */
export function isRevisionIdValue(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value) && value > 0);
}

/** `changes` jsonb biçimi. Olmayan anahtar "değişmedi" demektir; onayda yalnızca gelen anahtarlar yazılır. */
export type RevisionChanges = Partial<RevisionValues>;
