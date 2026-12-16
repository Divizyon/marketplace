import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { IMAGE_BUCKET } from "./bucket";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * İmzalı görsel URL'sinin ömrü (ADR v8 §4.3: kısa tutulur; tarayıcı ve CDN önbelleği bu süreyi aşmaz).
 * shortcut: ADR somut süre vermiyor; 5 dk varsayım, Tech Lead'e soruldu. Değişirse yalnızca bu sabit değişir.
 */
export const SIGNED_URL_TTL_SECONDS = 5 * 60;

/**
 * `storage_key`'ler için kısa ömürlü imzalı URL üretir (T-056 · AC-06). Ürün düzenleme, inceleme
 * önizlemesi ve vitrin aynı yardımcıyı kullanır.
 *
 * Oturum: `supabase` çağıranın istemcisidir (kullanıcının oturumu ya da ziyaretçi). Storage imza
 * üretirken `storage.objects` select kuralına (`marketplace.can_read_product_image`) bakar; bu
 * yardımcı kendi istemcisini açmaz, secret key kullanmaz.
 *
 * Yetki: çağıran, imzalamadan ÖNCE kendi kontrolünü yapar (ADR v8 §4.3):
 *   - ürün düzenleme: `requireProductMember`
 *   - inceleme önizlemesi: `requireProgramTeam`
 *   - vitrin: ürün Yayında ya da Arşivlendi (`public_products` / `public_product_images`)
 *
 * `bucket`: varsayılan ürün görselleri; ekip görselleri kendi bucket'ını verir (T-118).
 *
 * Dönüş: her anahtar için imzalı URL; üretilemeyen anahtar `null` (görsel kayıtlı ama
 * gösterilemez). Toplu hata da hata fırlatmaz, bütün anahtarlar `null` döner ve loglanır.
 */
export async function signStorageKeys(
  supabase: SupabaseClient,
  keys: readonly string[],
  bucket: string = IMAGE_BUCKET,
): Promise<Map<string, string | null>> {
  const unique = [...new Set(keys)];
  const result = new Map<string, string | null>(unique.map((key) => [key, null]));
  if (unique.length === 0) return result;

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);
  if (error) console.error("[shared/product-images] createSignedUrls:", error.message);
  for (const item of data ?? []) {
    if (item.path && result.has(item.path)) {
      result.set(item.path, item.error ? null : item.signedUrl);
    }
  }
  return result;
}
