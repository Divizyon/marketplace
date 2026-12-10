/**
 * Yayındaki üründe bağlantı ve tanıtım videosu revizyonu (T-009 · AC-1.2.2-06, ADR v8 §4.4). Saf
 * modül: sunucu ve istemci aynı kuralları kullanır.
 *
 * Sözleşme (`shared/revision/revision-fields.ts`; DB tarafı divizyon-veri'de bekleniyor):
 *  - `changes.links` ürünün önerilen TAM bağlantı listesidir: `[{ link_type, title, url }]`, her
 *    türden en fazla 1. Korunan bağlantılar da listededir. Anahtar yoksa bağlantılar değişmez.
 *  - `changes.video_url` önerilen video adresidir; `null` "video kaldırıldı" demektir.
 *  - Kontrol sonucu listede tutulmaz; gönderimde demo/mağaza bağlantıları yeniden kontrol edilir.
 *  - Canlı `product_links` ve `products.video_url` onaya kadar değişmez; vitrin eskisini gösterir.
 *
 * Metin formu (`saveRevision`) ve görsel bölümü de aynı `changes`'i yazar: her kayıt kendi
 * anahtarlarını değiştirip diğerlerini korur.
 */
import { normalizeRevisionLinks, sameRevisionLinks } from "@/shared/revision/revision-diff";
import type {
  RevisionChanges,
  RevisionField,
  RevisionLink,
} from "@/shared/revision/revision-fields";
import { normalizeText } from "@/shared/text";
import { isCheckedLinkType } from "./links-schemas";
import type { ProductLink, ProductLinkInput } from "./links-types";
import { changedFieldsOf } from "./revision-images";

/** Ekranda düzenlenen bağlantılar: açık taslaktaki öneri, yoksa yayındaki liste. */
export function currentRevisionLinks(
  published: readonly RevisionLink[],
  changes: RevisionChanges | null | undefined,
): RevisionLink[] {
  return normalizeRevisionLinks(changes?.links ?? published);
}

/** Ekranda düzenlenen video: açık taslaktaki öneri (`null` dahil), yoksa yayındaki değer. */
export function currentRevisionVideo(
  published: string | null,
  changes: RevisionChanges | null | undefined,
): string | null {
  return changes && Object.hasOwn(changes, "video_url") ? (changes.video_url ?? null) : published;
}

const sameText = (a: string | null, b: string | null) =>
  (a === null ? null : normalizeText(a) || null) === (b === null ? null : normalizeText(b) || null);

/**
 * Kaydedilecek `changes`: önceki taslağın diğer anahtarları korunur; `links` ve `video_url`
 * önerilen değerlerle değiştirilir. Yayındakiyle aynı olan anahtar çıkarılır.
 * `changed_fields` DB'nin sırasıyla (REVISION_FIELDS).
 */
export function withRevisionLinks(
  base: RevisionChanges,
  published: { links: readonly RevisionLink[]; video_url: string | null },
  proposed: { links: readonly ProductLinkInput[]; video_url: string | null },
): { changes: RevisionChanges; changed_fields: RevisionField[] } {
  const changes: RevisionChanges = { ...base };
  if (sameRevisionLinks(published.links, proposed.links)) delete changes.links;
  else changes.links = normalizeRevisionLinks(proposed.links);
  if (sameText(published.video_url, proposed.video_url)) delete changes.video_url;
  else changes.video_url = proposed.video_url;
  return { changes, changed_fields: changedFieldsOf(changes) };
}

/**
 * Ekranda gösterilecek bağlantılar. Önerilen bağlantının adresi yayındakiyle aynıysa yayındaki
 * kontrol sonucu gösterilir; yeni ya da değişen adres "kontrol edilmedi"dir (sonuç saklanmaz).
 */
export function toRevisionLinkViews(
  proposed: readonly RevisionLink[],
  published: readonly ProductLink[],
): ProductLink[] {
  return proposed.map((link) => {
    const live = published.find((p) => p.link_type === link.link_type && p.url === link.url);
    return {
      ...link,
      check_status: live?.check_status ?? null,
      checked_at: live?.checked_at ?? null,
    };
  });
}

/** Önerilen listede kontrol edilecek (Canlı Demo, App Store, Play Store) bağlantılar. */
export function checkedRevisionLinks(links: readonly RevisionLink[]): RevisionLink[] {
  return links.filter((link) => isCheckedLinkType(link.link_type));
}
