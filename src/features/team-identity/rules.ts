import type { CropRule } from "@/shared/images/types";
import type { TeamIdentityField, TeamImageKind } from "./types";

/**
 * Ekip kimliği kuralları (US-7.3.2). Saf modül: form ve sunucu aynı sabitleri kullanır. Dosya
 * boyutu ve tür kuralları ürün görselleriyle aynıdır (`shared/images/rules.ts`).
 */

/** Hikâye: düz metin, en fazla 600 karakter (AC-7.3.2-03; veritabanında da kısıt). */
export const STORY_MAX = 600;

/** Program Ekibi'nin kaldırma gerekçesi; veritabanı fonksiyonuyla aynı sınır. */
export const REASON_MAX = 500;

/** Logo kare ve en az 256×256, kapak 16:9 ve en az 1280×720 (AC-7.3.2-02). */
export const TEAM_IMAGE_RULES: Record<TeamImageKind, CropRule> = {
  logo: {
    aspect: { width: 1, height: 1 },
    min_size: { width: 256, height: 256 },
    messages: {
      too_small: "Logo en az 256×256 piksel olmalı.",
      aspect: "Logo için seçilen alan kare olmalı.",
      missing: "Logo için kare bir alan seçin.",
    },
  },
  cover: {
    aspect: { width: 16, height: 9 },
    min_size: { width: 1280, height: 720 },
    messages: {
      too_small: "Kapak görseli en az 1280×720 piksel olmalı.",
      aspect: "Kapak için seçilen alan 16:9 oranında olmalı.",
      missing: "Kapak için 16:9 bir alan seçin.",
    },
  },
};

export const FIELD_LABELS: Record<TeamIdentityField, string> = {
  logo: "Logo",
  cover: "Kapak",
  story: "Hikâye",
};

/** Veritabanındaki `char_length` gibi kod noktası sayar: emoji tek karakterdir. */
export function count_characters(text: string): number {
  return [...text].length;
}
