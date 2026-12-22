import "server-only";
import { cacheLife } from "next/cache";
import { createPublicClient } from "@/lib/supabase/server";
import { IMAGE_BUCKET } from "./bucket";

/**
 * Herkese açık görsellerin imzalı adresi. Adres her okumada yenilenirse CDN ve tarayıcı önbelleği
 * boşa düşer, görsel her sayfa açılışında Supabase'den baştan iner. Bu yüzden adres dosya başına
 * bir kez üretilir ve paylaşılır. Storage yanıtının `Expires` başlığı imzanın bitişidir: tarayıcı
 * görseli bu ömür boyunca saklar, dosyanın `cacheControl`'ü etkilemez (23 Ara ölçümü).
 *
 * Yayından kaldırılan görselin elde kalan adresi en fazla bu süre kadar açılır (ADR v8 §4.3).
 */
export const PUBLIC_SIGNED_URL_TTL_SECONDS = 24 * 60 * 60;

/** Sunucu örnekleri arasında paylaşılan katman (Vercel Runtime Cache). */
export const SHARED_URL_CACHE_LIFE = {
  stale: 60,
  revalidate: 18 * 60 * 60,
  expire: 20 * 60 * 60,
} as const;

/** Örneğin kendi belleği: paylaşılan önbelleğin okuma kotasını korur. */
export const LOCAL_URL_CACHE_LIFE = {
  stale: 60,
  revalidate: 60 * 60,
  expire: 2 * 60 * 60,
} as const;

async function sign_shared(bucket: string, key: string): Promise<string> {
  "use cache: remote";
  cacheLife(SHARED_URL_CACHE_LIFE);

  const { data, error } = await createPublicClient()
    .storage.from(bucket)
    .createSignedUrl(key, PUBLIC_SIGNED_URL_TTL_SECONDS);
  // Hata önbelleğe yazılmaz: sonraki okuma yeniden dener.
  if (error) {
    console.error("[shared/product-images] createSignedUrl:", error.message);
    throw new Error(error.message);
  }
  return data.signedUrl;
}

async function sign_local(bucket: string, key: string): Promise<string> {
  "use cache";
  cacheLife(LOCAL_URL_CACHE_LIFE);
  return sign_shared(bucket, key);
}

/**
 * Herkese açık görünümlerden okunan anahtarlar için ortak imzalı adres; dönüş `signStorageKeys` ile
 * aynıdır. İmza her zaman oturumsuz istemciyle alınır: Storage kuralı taslak, inceleme ve
 * yayından kaldırılmış görseli imzalamaz, bunlar paylaşılan önbelleğe giremez. Düzenleme ve
 * inceleme ekranları `signStorageKeys` kullanır.
 *
 * Anahtarlar tek tek önbelleklenir: aynı görsel bütün listelerde aynı adresi alır, listeye yeni
 * ürün girince diğer adresler değişmez.
 */
export async function signPublicStorageKeys(
  keys: readonly string[],
  bucket: string = IMAGE_BUCKET,
): Promise<Map<string, string | null>> {
  const unique = [...new Set(keys)];
  return new Map(
    await Promise.all(
      unique.map(async (key): Promise<[string, string | null]> => {
        try {
          return [key, await sign_local(bucket, key)];
        } catch {
          return [key, null];
        }
      }),
    ),
  );
}
