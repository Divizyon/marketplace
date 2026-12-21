/**
 * Yönetim listelerinin arama kutusu için ortak kurallar (T: inceleme paneli). Arama sunucuda,
 * PostgreSQL'de yapılır; sayfa adresinde `q` olarak durur.
 *
 * Türkçe İ/i, I/ı eşleşmesi migration'sız çözülür: `marketplace.search_normalize` sütuna
 * PostgREST'ten uygulanamadığı için desen, harf sınıflarıyla (`[iIıİ]`) üretilir ve `imatch`
 * (`~*`) ile sorgulanır. Böylece sütunun harmanından (collation) bağımsız eşleşir.
 */

export const SEARCH_PARAM = "q";
export const SEARCH_MAX_LENGTH = 64;

/** Adresteki ham değeri doğrular: ilk değer, boşluklar teke iner, kırpılır, 64 harfe kesilir. */
export function parseSearch(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const text = (value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, SEARCH_MAX_LENGTH).join("").trim();
}

/** Büyük/küçük biçimleri tek sınıfta toplanan Türkçe harfler. */
const LETTER_CLASS: Record<string, string> = {
  i: "[iIıİ]",
  I: "[iIıİ]",
  ı: "[iIıİ]",
  İ: "[iIıİ]",
  ş: "[şŞ]",
  Ş: "[şŞ]",
  ç: "[çÇ]",
  Ç: "[çÇ]",
  ğ: "[ğĞ]",
  Ğ: "[ğĞ]",
  ö: "[öÖ]",
  Ö: "[öÖ]",
  ü: "[üÜ]",
  Ü: "[üÜ]",
};

const REGEX_SPECIAL = /[\\^$.|?*+()[\]{}]/;

/** Metni PostgreSQL düzenli ifadesine çevirir: özel karakterler kaçırılır, Türkçe harfler sınıflanır. */
export function turkishPattern(text: string): string {
  return Array.from(text)
    .map((char) => LETTER_CLASS[char] ?? (REGEX_SPECIAL.test(char) ? `\\${char}` : char))
    .join("");
}

const ASCII_FOLD: Record<string, string> = {
  ı: "i",
  İ: "i",
  ş: "s",
  Ş: "s",
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ö: "o",
  Ö: "o",
  ü: "u",
  Ü: "u",
};

/** Adres parçası (`slug`) yalnız ASCII'dir: Türkçe harfler karşılığına indirilir. */
export function asciiPattern(text: string): string {
  return turkishPattern(Array.from(text, (char) => ASCII_FOLD[char] ?? char).join(""));
}

/** PostgREST `or(...)` değerinde çift tırnak içine alır; `\` ve `"` kaçırılır. */
function quote(value: string): string {
  return `"${value.replace(/[\\"]/g, "\\$&")}"`;
}

type Columns = {
  /** Türkçe harfli metin sütunları (ürün adı gibi). */
  text: readonly string[];
  /** ASCII sütunlar (slug gibi). */
  ascii?: readonly string[];
};

/** `query.or(...)` için süzgeç dizesi; sütunlardan biri eşleşirse satır gelir. */
export function searchFilter(q: string, { text, ascii = [] }: Columns): string {
  const pattern = turkishPattern(q);
  const ascii_pattern = asciiPattern(q);
  return [
    ...text.map((column) => `${column}.imatch.${quote(pattern)}`),
    ...ascii.map((column) => `${column}.imatch.${quote(ascii_pattern)}`),
  ].join(",");
}
