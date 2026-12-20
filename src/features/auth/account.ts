/** Karşılama çerezi: başarılı girişte bırakılır, ilk sayfada bir kez "Hoş geldin" gösterilip silinir. */
export const WELCOME_COOKIE = "mp_welcome";

/** Avatar baş harfleri: adın ilk ve son kelimesi; ad yoksa e-postanın ilk harfi. */
export function initialsOf(name: string | null, email: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1
      ? words[0][0] + words[words.length - 1][0]
      : (words[0]?.[0] ?? email?.trim()[0]);
  return letters ? letters.toLocaleUpperCase("tr-TR") : "?";
}

/** "Hoş geldin, Ad" için yalnız ilk ad. */
export function firstNameOf(name: string | null): string | null {
  return name?.trim().split(/\s+/)[0] || null;
}
