/**
 * Seçki başlığı tekilliği (T-170 · AC-4.1.1-03, PO kararı 21 Ara): etkin (arşivde olmayan) seçkilerde aynı
 * başlık engellenir. Asıl garanti veritabanındadır (divizyon-veri · `selections_title_active_key`, ihlal
 * `23505` / `duplicate_title`); buradaki karşılaştırma ön kontrol ve ad önerisi içindir ve veritabanındaki
 * `marketplace.search_normalize(btrim(title))` ile aynı sonucu verir.
 */
import { normalizeText } from "@/shared/text";
import { SELECTION_LIMITS } from "./types";

/**
 * Karşılaştırma biçimi: kırpılmış, iç boşlukları teke inmiş, Türkçe küçük harf; `ı` da `i` sayılır
 * (`search_normalize` gibi). Böylece "İstanbul", "istanbul", "ISTANBUL" ve "ıstanbul" aynıdır.
 */
export function comparableTitle(title: string): string {
  return normalizeText(title).replace(/\s+/g, " ").toLocaleLowerCase("tr-TR").replace(/ı/g, "i");
}

/** Başlık verilen başlıklardan biriyle aynı mı? Boş başlık hiçbiriyle aynı sayılmaz. */
export function hasSameTitle(title: string, existingTitles: readonly string[]): boolean {
  const target = comparableTitle(title);
  if (!target) return false;
  return existingTitles.some((existing) => comparableTitle(existing) === target);
}

const NUMBER_SUFFIX = /\s*\((\d+)\)$/;

/** Sondaki " (N)" ekini atar: "Demo Günü (2)" → "Demo Günü". Kalan 3 karakterden kısaysa başlık olduğu gibi döner. */
export function titleRoot(title: string): string {
  const trimmed = normalizeText(title);
  const root = trimmed.replace(NUMBER_SUFFIX, "").trim();
  return [...root].length >= SELECTION_LIMITS.title_min ? root : trimmed;
}

function withNumber(root: string, n: number): string {
  const suffix = ` (${n})`;
  const room = SELECTION_LIMITS.title_max - [...suffix].length;
  return `${[...root].slice(0, room).join("").trimEnd()}${suffix}`;
}

/**
 * Arşivden geri getirmede önerilen ad (T-170 · PO kararı 21 Ara): kök başlığa " (2)", " (3)"… eklenir,
 * etkin başlıklarda olmayan ilki döner. Uzun başlıkta kök kısaltılır, ad 100 karakteri aşmaz. Öneri yalnız
 * kolaylıktır; seçilen ad veritabanında yeniden denetlenir.
 */
export function suggestFreeTitle(title: string, activeTitles: readonly string[]): string {
  const root = titleRoot(title);
  const taken = new Set(activeTitles.map(comparableTitle));
  for (let n = 2; n < 1000; n += 1) {
    const candidate = withNumber(root, n);
    if (!taken.has(comparableTitle(candidate))) return candidate;
  }
  return withNumber(root, 1000);
}
