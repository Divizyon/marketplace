import { participantProfilePath } from "../paths";

/**
 * Profil kısa bağlantı kodu biçimi (T-116 · divizyon-veri #282 `profiles_short_code_format`).
 * 8 karakter, karışmayan 31 harf/rakam.
 */
export const PROFILE_SHORT_CODE_PATTERN = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;

export type ProfileCardSize = "square" | "landscape";

export const PROFILE_CARD_DIMENSIONS: Record<ProfileCardSize, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  landscape: { width: 1200, height: 630 },
};

export function normalizeProfileShortCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Profil kısa bağlantısı: `/p/<kod>` (PO kararı 16 Ara: /s/ seçki, /p/ profil, /k/ koleksiyon). */
export function profileShortLinkPath(shortCode: string): string {
  return `/p/${encodeURIComponent(normalizeProfileShortCode(shortCode))}`;
}

/** İndirilebilir profil paylaşım kartı yolu (T-116 · AC-7.2.4-01/02). */
export function profileCardPath(userId: string, size: ProfileCardSize): string {
  return `${participantProfilePath(userId.toLowerCase())}/card?size=${size}`;
}

/**
 * Sorgu parametresindeki `size` değerini doğrular. Boşsa varsayılan `landscape` (`1200×630`);
 * desteklenmeyen değerde `null` döner (route 400 verir).
 */
export function parseProfileCardSize(raw: string | null): ProfileCardSize | null {
  if (raw === null || raw === "") return "landscape";
  if (raw === "square" || raw === "landscape") return raw;
  return null;
}
