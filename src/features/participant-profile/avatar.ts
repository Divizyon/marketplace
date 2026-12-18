/** Avatar zemini: kişiye göre %18–46 arasından sabit oran (DESIGN.md · Avatar ve katılımcı). */
export function avatarMix(key: string): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `${18 + (hash % 29)}%`;
}

/** Baş harfler, en fazla 2 (DESIGN.md · Avatar ve katılımcı). */
export function initials(name: string, surname: string): string {
  const letters = `${name.trim().charAt(0)}${surname.trim().charAt(0)}` || "?";
  return letters.toLocaleUpperCase("tr-TR");
}
