/**
 * Koleksiyonun kalıcı sayfa adresi (`collections.slug`). Veritabanında benzersizdir ve sonradan
 * değişmez; başlık değişse de bağlantı bozulmaz.
 */
const TITLE_PART_MAX = 60;
const TURKISH: Record<string, string> = { ı: "i", ğ: "g", ü: "u", ş: "s", ö: "o", ç: "c" };

/**
 * Başlık + form anahtarının ilk 8 karakteri. Anahtar sayfada bir kez üretilir: aynı formun ikinci
 * gönderimi aynı adresi üretir ve benzersizlik kuralına takılır (çift kayıt engeli); aynı başlıklı
 * iki koleksiyonun adresi ise farklıdır.
 */
export function collection_slug(title: string, form_key: string): string {
  const base = title
    .toLocaleLowerCase("tr-TR")
    .replace(/[ığüşöç]/g, (char) => TURKISH[char])
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, (chars) => (/^\p{M}+$/u.test(chars) ? "" : "-"))
    .slice(0, TITLE_PART_MAX)
    .replace(/^-+|-+$/g, "");
  return `${base || "koleksiyon"}-${form_key.toLowerCase().slice(0, 8)}`;
}
