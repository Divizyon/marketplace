import { PRESENT_PATH, PRESENTER_PATH } from "./paths";
import type { WritePhase } from "./presentation-actions";
import type { PresentationState } from "./types";

/**
 * Sahnenin tarayıcıda sakladıkları (T-075, T-107). Hepsi giriş yapan kullanıcıya bağlıdır.
 * - localStorage: yalnızca son durum, sürüm ve bekleyen yazım. Yenilemede ya da tarayıcı kapatılıp
 *   açılınca sunum kaldığı yerden sürer (AC-4.2.5-02).
 * - Cache API: kapaklar ürün kimliğiyle blob olarak (imzalı URL 5 dk'da dolar; anahtar URL değil).
 * - Sayfa kopyaları public/sw.js'in önbelleğinde (`presentation-sw:<sürüm>:user:<kullanıcı>`).
 * Depolama kapalı ya da doluysa (gizli pencere, kota) sessizce atlanır: sunum yine çalışır.
 */

/** İnternetsiz kopyaların en uzun ömrü (PO kararı 15 Ara): sayfa kopyası, yerel kayıt, kapaklar. */
export const OFFLINE_MAX_AGE_MS = 8 * 60 * 60 * 1000;

const LOCAL_PREFIX = "presentation:";
const SW_PREFIX = "presentation-sw:";

/** Sunucuya yazılacak durum: aşama ve sahnedeki ürün. */
export type Desired = { phase: WritePhase; product_id: string | null };

export type LocalPresentation = {
  state: PresentationState;
  /** Yerel durumun dayandığı sunum kaydı sürümü. */
  version: string | null;
  /** Sunucuya henüz yazılmamış son geçiş. */
  pending: Desired | null;
};

type StoredPresentation = LocalPresentation & { saved_at: number };

/** Anahtar ve kapak önbelleği adı: `presentation:<kullanıcı>:<seçki>`. */
const local_key = (viewer_id: string, selection_id: string) =>
  `${LOCAL_PREFIX}${viewer_id}:${selection_id}`;

function read_stored(key: string): StoredPresentation | null {
  try {
    const raw = localStorage.getItem(key);
    const value = raw ? (JSON.parse(raw) as StoredPresentation) : null;
    const age = Date.now() - (value?.saved_at ?? Number.NaN);
    return age >= 0 && age <= OFFLINE_MAX_AGE_MS ? value : null; // NaN: eski biçim, süresi geçmiş
  } catch {
    return null;
  }
}

export function load_local(viewer_id: string, selection_id: string): LocalPresentation | null {
  const value = read_stored(local_key(viewer_id, selection_id));
  if (value?.state?.selection_id !== selection_id) return null;
  const { state, version, pending } = value;
  return { state, version, pending };
}

export function save_local(
  viewer_id: string,
  selection_id: string,
  value: LocalPresentation,
): void {
  try {
    const stored: StoredPresentation = { ...value, saved_at: Date.now() };
    localStorage.setItem(local_key(viewer_id, selection_id), JSON.stringify(stored));
  } catch {
    // Kota ya da gizli pencere: yenilemede DB'deki durumdan devam edilir.
  }
}

/**
 * Yenilemede hangi durumdan devam edilir. Sürüm kaydın `updated_at`'idir: yerel kayıt sayfadaki
 * sürümden eski değilse yerel durum ve bekleyen yazım kazanır. İnternetsiz yenilemede sayfa
 * önbellekten, açılıştaki eski sürümle gelir; yerel kayıt o sürümden yenidir (T-107). İnternet varken
 * sayfa günceldir: başka pencere ya da cihaz yazdıysa yerel kayıt eskidir, DB kazanır. Önce birebir
 * eşitliğe bakılır (ikisi de null dahil); sonra null ya da ayrıştırılamayan sürümde DB kazanır.
 */
export function resume_from(
  local: LocalPresentation | null,
  db_version: string | null,
): LocalPresentation | null {
  if (!local) return null;
  // İkisi de null: sunum kaydı henüz hiç yazılmadı (ilk koşu), yerel ilerleme korunur.
  if (local.version === db_version) return local;
  if (!local.version || !db_version) return null;
  return micros(local.version) >= micros(db_version) ? local : null; // NaN: DB kazanır
}

/** `updated_at` mikrosaniye hassasiyetiyle: Date.parse milisaniyede keser, aynı ms'deki yazımlar ayrılmaz. */
function micros(version: string): number {
  const fraction = /\.(\d+)/.exec(version)?.[1] ?? "";
  return Date.parse(version) * 1000 + Number(fraction.slice(3, 6).padEnd(3, "0"));
}

/** Kapak indirme süresi sınırı: ağ takılırsa "Sunum hazırlanıyor" sonsuza dek kalmaz. */
export const COVER_TIMEOUT_MS = 10_000;

const cover_key = (selection_id: string, product_id: string) =>
  `/__presentation/${selection_id}/cover/${product_id}`;

/**
 * Kapakları sunum başlarken indirir ve Cache API'ye ürün kimliğiyle yazar (AC-4.2.5-01). Dönüş:
 * ürün → gösterilecek adres (blob URL). İndirilemezse önceki sunumdan önbellekteki kopya, o da
 * yoksa imzalı URL (tarayıcının görsel önbelleği; internet varken sorun yok, CORS engeline karşı).
 * Kapağı olmayan ürün `null`. `cache_only`: sayfa SW kopyasından geldi, imzalı adres yok; yalnızca
 * önbellekteki kopya kullanılır, yoksa `null`.
 */
export async function preload_covers(
  viewer_id: string,
  selection_id: string,
  covers: readonly { product_id: string; url: string | null }[],
  cache_only = false,
): Promise<Map<string, string | null>> {
  const cache =
    typeof caches === "undefined"
      ? null
      : await caches.open(local_key(viewer_id, selection_id)).catch(() => null);
  const entries = await Promise.all(
    covers.map(async ({ product_id, url }): Promise<[string, string | null]> => {
      if (!url && !cache_only) return [product_id, null];
      const key = cover_key(selection_id, product_id);
      try {
        if (!url) throw new Error("imzalı adres yok");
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

/**
 * Bu cihazda başka kullanıcıya ait, eski biçimli ya da süresi geçmiş her şeyi siler: yerel kayıtlar,
 * kapaklar ve SW sayfa kopyaları. `viewer_id` null ise hepsini siler (kapatma anahtarı). Açık
 * seçkinin kapakları kalır: sahne onları aynı anda yeniden yazıyor olabilir. Başka kullanıcının
 * yazılmamış geçişi de silinir (güvenlik önce).
 */
export async function prune_offline(
  viewer_id: string | null,
  open_selection_id: string | null = null,
): Promise<void> {
  const fresh = new Set<string>();
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "");
    for (const key of keys.filter((k) => k.startsWith(LOCAL_PREFIX))) {
      const [, owner, selection_id] = key.split(":");
      if (viewer_id && owner === viewer_id && selection_id && read_stored(key)) {
        fresh.add(selection_id);
      } else localStorage.removeItem(key);
    }
  } catch {
    // Depolama kapalı: silinecek kayıt da yok.
  }
  if (typeof caches === "undefined") return;
  const names = await caches.keys().catch(() => [] as string[]);
  const stale = names.filter((name) => {
    if (viewer_id === null) return name.startsWith(SW_PREFIX) || name.startsWith(LOCAL_PREFIX);
    if (name.startsWith(SW_PREFIX)) {
      return name.includes(":user:") && !name.endsWith(`:user:${viewer_id}`);
    }
    if (!name.startsWith(LOCAL_PREFIX)) return false;
    const [, owner, selection_id] = name.split(":");
    if (owner !== viewer_id || !selection_id) return true;
    return selection_id !== open_selection_id && !fresh.has(selection_id);
  });
  await Promise.all(stale.map((name) => caches.delete(name).catch(() => false)));
}

/** Tüm SW sayfa kopyaları ve hash'li dosyalar (kapatma anahtarı); yerel kayıt ve kapaklar kalır. */
export async function clear_offline_pages(): Promise<void> {
  if (typeof caches === "undefined") return;
  const names = await caches.keys().catch(() => [] as string[]);
  const pages = names.filter((name) => name.startsWith(SW_PREFIX));
  await Promise.all(pages.map((name) => caches.delete(name).catch(() => false)));
}

/** Seçki yayında değilse iki sunum sayfasının kopyası silinir (yalnız yayındaki seçki saklanır). */
export async function forget_offline_pages(selection_id: string): Promise<void> {
  if (typeof caches === "undefined") return;
  const names = await caches.keys().catch(() => [] as string[]);
  const pages = [PRESENT_PATH(selection_id), PRESENTER_PATH(selection_id)];
  await Promise.all(
    names
      .filter((name) => name.startsWith(SW_PREFIX) && name.includes(":user:"))
      .map(async (name) => {
        const cache = await caches.open(name);
        await Promise.all(pages.map((page) => cache.delete(new URL(page, location.origin).href)));
      }),
  ).catch(() => undefined);
}
