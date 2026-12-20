/** Avatar zemini: kişiye göre %18–46 arasından sabit oran (DESIGN.md · Avatar ve katılımcı). */
export function avatarMix(key: string): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `${18 + (hash % 29)}%`;
}

const STARTS_WITH_LETTER = /^\p{L}/u;

/**
 * Baş harfler, en fazla 2 (DESIGN.md · Avatar ve katılımcı).
 * Harfle başlayan ilk iki kelimenin ilk harflerini `tr-TR` kurallarıyla büyük harfe çevirir;
 * rakam veya simgeyle başlayan kelimeler atlanır. Hiç harfle başlayan kelime yoksa `?` döner.
 */
export function initials(name: string, surname: string): string {
  const words = `${name} ${surname}`
    .trim()
    .split(/\s+/)
    .filter((word) => STARTS_WITH_LETTER.test(word));

  const letters = words
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("");

  return (letters || "?").toLocaleUpperCase("tr-TR");
}
