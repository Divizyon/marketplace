/**
 * Profil kısa bağlantı kodu biçimi (T-116 · divizyon-veri #282 `profiles_short_code_format`).
 * 8 karakter, karışmayan 31 harf/rakam.
 */
export const PROFILE_SHORT_CODE_PATTERN = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;

export function normalizeProfileShortCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Profil kısa bağlantısı: `/p/<kod>` (PO kararı 16 Ara: /s/ seçki, /p/ profil, /k/ koleksiyon). */
export function profileShortLinkPath(shortCode: string): string {
  return `/p/${encodeURIComponent(normalizeProfileShortCode(shortCode))}`;
}
