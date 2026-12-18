/** İlk iki sözcüğün baş harfleri; tek sözcükte ilk iki harf. "Çınar Ekibi" → "ÇE". */
export function team_initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1
      ? words
          .slice(0, 2)
          .map((word) => [...word][0])
          .join("")
      : [...(words[0] ?? "?")].slice(0, 2).join("");
  return letters.toLocaleUpperCase("tr-TR");
}
