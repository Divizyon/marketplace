import { checkHttpsUrl, LINK_TYPES, type LinkType } from "@/shared/product-rules/links";
import { normalizeText } from "@/shared/text";
import type { RevisionLink } from "./revision-fields";

/**
 * `changes.links` değerini doğrular (çalışma anı; DB `check_revision_changes` de denetler · T-009).
 * Kural: dizi, en fazla `LINK_TYPES` kadar öğe; her öğe yalnızca `link_type`, `title`, `url`
 * taşır; tür bilinen bir kod ve tekrarsız; başlık boş değil; adres https kuralına uyar.
 * Başlık üst sınırı ürün formundadır (`features/product-submission/links-schemas.ts`) ve DB'de
 * yeniden denetlenir. Geçersizse `null`. Dönen liste kanonik sıradadır (`LINK_TYPES`).
 */
export function parseRevisionLinks(value: unknown): RevisionLink[] | null {
  if (!Array.isArray(value) || value.length > LINK_TYPES.length) return null;
  const links: RevisionLink[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    if (Object.keys(item).length !== 3) return null;
    const { link_type, title, url } = item as Record<string, unknown>;
    if (typeof link_type !== "string" || !(LINK_TYPES as readonly string[]).includes(link_type)) {
      return null;
    }
    if (typeof title !== "string" || !normalizeText(title)) return null;
    if (typeof url !== "string" || !checkHttpsUrl(url).ok) return null;
    links.push({ link_type: link_type as LinkType, title, url });
  }
  if (new Set(links.map((l) => l.link_type)).size !== links.length) return null;
  return sortRevisionLinks(links);
}

/** `LINK_TYPES` sırası; liste karşılaştırması ve kayıt bu sırayla yapılır. */
export function sortRevisionLinks(links: readonly RevisionLink[]): RevisionLink[] {
  return [...links].sort(
    (a, b) => LINK_TYPES.indexOf(a.link_type) - LINK_TYPES.indexOf(b.link_type),
  );
}
