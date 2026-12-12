import type { WritePhase } from "./presentation-actions";
import type { PresentationState } from "./types";

/**
 * Sahnenin tarayıcıda sakladıkları (T-075; Tech Lead kararı 12 Ara: Service Worker yok).
 * - localStorage: yalnızca son durum, sürüm ve bekleyen yazım. İnternet varken yenilemede ya da
 *   tarayıcı kapatılıp açılınca sunum kaldığı yerden sürer (AC-4.2.5-02). Önceden yüklenmiş veri
 *   burada tutulmaz: Service Worker olmadan sayfa internetsiz açılamaz, o veri hiç okunmazdı.
 * - Cache API: kapaklar ürün kimliğiyle blob olarak (imzalı URL 5 dk'da dolar; anahtar URL değil).
 * Depolama kapalı ya da doluysa (gizli pencere, kota) sessizce atlanır: sunum yine çalışır.
 */

/** Sunucuya yazılacak durum: aşama ve sahnedeki ürün. */
export type Desired = { phase: WritePhase; product_id: string | null };

export type LocalPresentation = {
  state: PresentationState;
  /** Yerel durumun dayandığı sunum kaydı sürümü. */
  version: string | null;
  /** Sunucuya henüz yazılmamış son geçiş. */
  pending: Desired | null;
};

const local_key = (selection_id: string) => `presentation:${selection_id}`;

export function load_local(selection_id: string): LocalPresentation | null {
  try {
    const raw = localStorage.getItem(local_key(selection_id));
    const value = raw ? (JSON.parse(raw) as LocalPresentation) : null;
    return value?.state?.selection_id === selection_id ? value : null;
  } catch {
    return null;
  }
}

export function save_local(selection_id: string, value: LocalPresentation): void {
  try {
    localStorage.setItem(local_key(selection_id), JSON.stringify(value));
  } catch {
    // Kota ya da gizli pencere: yenilemede DB'deki durumdan devam edilir.
  }
}

/**
 * Yenilemede hangi durumdan devam edilir: yerel kayıt DB'deki sürüme dayanıyorsa (o sürümden beri
 * başka yazım olmadıysa) yerel durum ve bekleyen yazımı kazanır; aksi halde DB.
 */
export function resume_from(
  local: LocalPresentation | null,
  db_version: string | null,
): LocalPresentation | null {
  return local && local.version === db_version ? local : null;
}

/** Kapak indirme süresi sınırı: ağ takılırsa "Sunum hazırlanıyor" sonsuza dek kalmaz. */
export const COVER_TIMEOUT_MS = 10_000;

const cache_name = (selection_id: string) => `presentation:${selection_id}`;
const cover_key = (selection_id: string, product_id: string) =>
  `/__presentation/${selection_id}/cover/${product_id}`;

/**
 * Kapakları sunum başlarken indirir ve Cache API'ye ürün kimliğiyle yazar (AC-4.2.5-01). Dönüş:
 * ürün → gösterilecek adres (blob URL). İndirilemezse önceki sunumdan önbellekteki kopya, o da
 * yoksa imzalı URL (tarayıcının görsel önbelleği; internet varken sorun yok, CORS engeline karşı).
 * Kapağı olmayan ürün `null`.
 */
export async function preload_covers(
  selection_id: string,
  covers: readonly { product_id: string; url: string | null }[],
): Promise<Map<string, string | null>> {
  const cache =
    typeof caches === "undefined"
      ? null
      : await caches.open(cache_name(selection_id)).catch(() => null);
  const entries = await Promise.all(
    covers.map(async ({ product_id, url }): Promise<[string, string | null]> => {
      if (!url) return [product_id, null];
      const key = cover_key(selection_id, product_id);
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(COVER_TIMEOUT_MS) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        await cache?.put(key, new Response(blob, { headers: { "Content-Type": blob.type } }));
        return [product_id, URL.createObjectURL(blob)];
      } catch {
        const cached = await cache?.match(key).catch(() => undefined);
        if (cached) return [product_id, URL.createObjectURL(await cached.blob())];
        return [product_id, url];
      }
    }),
  );
  return new Map(entries);
}
