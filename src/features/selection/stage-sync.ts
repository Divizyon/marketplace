import type { StepAction } from "./presentation";
import type { PresentationState } from "./types";

/**
 * Aynı bilgisayardaki sahne ve sunucu penceresinin BroadcastChannel sözleşmesi (T-074). Sahne tek
 * yazardır: sunucu görünümü komut gönderir, sahne durumu ve yazım durumunu yayınlar. Mesajlarda
 * etkinlik notu yoktur; sunucu görünümü notları kendi sunucu okumasıyla alır (AC-4.2.4-02).
 */

export const presentation_channel = (selection_id: string) => `presentation:${selection_id}`;

/** Yalnızca sunucu görünümünde gösterilen yazım durumu (AC-4.2.5-01: çevrimdışı göstergesi). */
export type StageStatus = {
  /** Son yazım denemesi sunucuya ulaştı mı. */
  online: boolean;
  /** Sunucuya henüz yazılmamış bir geçiş var mı. */
  pending: boolean;
  /** Sunumun başladığı an (geçen süre için). */
  started_at: string | null;
  /** Sunucuya yönelik uyarılar (atlanan ürünler, yazılamayan durum). */
  warnings: string[];
  /** Sunum sırasında yayından kalkan ürünler: sunucu görünümü de "Sıradaki"de sahne gibi atlar. */
  unavailable: string[];
};

export type StageMessage =
  { type: "state"; state: PresentationState; status: StageStatus } | { type: "closed" };

export type PresenterMessage = { type: "hello" } | { type: "command"; action: StepAction };
