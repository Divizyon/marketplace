import { participantProfilePath } from "@/shared/participant-profile/paths";

/** Herkese açık kişi arama sonucu (yalnızca `marketplace.public_profiles` alanları). */
export type ShowcasePerson = {
  user_id: string;
  name: string;
  headline: string | null;
  photo_url: string | null;
  profile_href: string;
};

/** `marketplace.public_profiles` görünümünden okunan ham satır. */
export type PublicProfileSearchRow = {
  user_id: string | null;
  name: string | null;
  surname: string | null;
  headline: string | null;
  avatar_url: string | null;
};

/** Üst arama menüsünde grup başına en fazla bu kadar sonuç gösterilir. */
export const HEADER_SEARCH_GROUP_LIMIT = 5;

/** Vitrin sonuç sayfasında gösterilecek en fazla kişi sayısı. */
export const SHOWCASE_PEOPLE_LIMIT = 12;

/**
 * Türkçe arama normalizasyonu: büyük/küçük harf ile `İ/i`, `I/ı` farkını kapatır
 * (`İstanbul / istanbul / ISTANBUL / ıstanbul` ve `Işık / ışık / IŞIK` eşleşir).
 */
export function foldTurkishSearch(text: string): string {
  return text
    .normalize("NFC")
    .toLocaleLowerCase("tr")
    .replace(/\u0307/g, "")
    .replace(/ı/g, "i")
    .replace(/\s+/g, " ")
    .trim();
}

/** Ad-soyadı tek metinde birleştirir; ikisi de boşsa `""` döner. */
export function formatPersonName(name: string | null, surname: string | null): string {
  return [name, surname]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

/** Avatar baş harfleri: ilk ve son sözcüğün baş harfi, tek sözcükte ilk iki harf. */
export function personInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1
      ? [...parts[0]][0] + [...parts[parts.length - 1]][0]
      : [...(parts[0] ?? "?")].slice(0, 2).join("");
  return letters.toLocaleUpperCase("tr-TR");
}

/** Avatar zemini: kişiye göre %18–46 arasından sabit oran (ProductDetail ile aynı kalıp). */
export function personAvatarMix(key: string): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `${18 + (hash % 29)}%`;
}

export type MatchedPublicProfile = {
  user_id: string;
  name: string;
  headline: string | null;
  avatar_url: string | null;
  profile_href: string;
};

/**
 * `marketplace.public_profiles` satırlarını arama metnine göre süzer ve alaka sırasına dizer.
 * Tüm sözcüklerin ad-soyad veya başlıkta geçmesi gerekir. Ad/soyad eşleşmeleri başlıktan üstte gelir.
 */
export function filterAndRankPeople(
  rows: readonly PublicProfileSearchRow[],
  rawQuery: string,
  limit = SHOWCASE_PEOPLE_LIMIT,
): MatchedPublicProfile[] {
  const query = foldTurkishSearch(rawQuery);
  if (!query || limit <= 0) return [];
  const tokens = query.split(" ").filter(Boolean);
  if (tokens.length === 0) return [];

  const matched: { rank: number; item: MatchedPublicProfile }[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const user_id = row.user_id?.trim();
    if (!user_id || seen.has(user_id)) continue;
    const fullName = formatPersonName(row.name, row.surname);
    if (!fullName) continue;

    const headline = row.headline?.trim() || null;
    const foldedFull = foldTurkishSearch(fullName);
    const foldedName = foldTurkishSearch(row.name ?? "");
    const foldedSurname = foldTurkishSearch(row.surname ?? "");
    const foldedHeadline = headline ? foldTurkishSearch(headline) : "";
    const combined = foldedHeadline ? `${foldedFull} ${foldedHeadline}` : foldedFull;

    if (!tokens.every((token) => combined.includes(token))) continue;

    let rank = 3;
    if (foldedFull === query || foldedName === query || foldedSurname === query) {
      rank = 0;
    } else if (
      foldedFull.startsWith(query) ||
      foldedName.startsWith(query) ||
      foldedSurname.startsWith(query)
    ) {
      rank = 1;
    } else if (tokens.every((token) => foldedFull.includes(token))) {
      rank = 2;
    }

    seen.add(user_id);
    matched.push({
      rank,
      item: {
        user_id,
        name: fullName,
        headline,
        avatar_url: row.avatar_url?.trim() || null,
        profile_href: participantProfilePath(user_id),
      },
    });
  }

  matched.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const byName = a.item.name.localeCompare(b.item.name, "tr");
    return byName !== 0 ? byName : a.item.user_id.localeCompare(b.item.user_id);
  });

  return matched.slice(0, limit).map((entry) => entry.item);
}
