/** Karşılama çerezi: başarılı girişte bırakılır, ilk sayfada bir kez "Hoş geldin" gösterilip silinir. */
export const WELCOME_COOKIE = "mp_welcome";

/** "Hoş geldin, Ad" için yalnız ilk ad. */
export function firstNameOf(name: string | null): string | null {
  return name?.trim().split(/\s+/)[0] || null;
}
