import "server-only";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { MATURITY_LABELS } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { sign_collection_covers } from "./cover-upload";
import { COLLECTION_LOAD_FAILED } from "./types";

/**
 * Gömme ve paylaşım kartının ziyaretçi okuması (T-131). Yalnızca herkese açık görünümler okunur:
 * kapalı, taslak ve tarih dışı koleksiyon `public_collections`'ta yoktur ve `null` döner.
 */
type Supabase = Awaited<ReturnType<typeof createClient>>;

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COVER_FETCH_TIMEOUT_MS = 10_000;
/** Kartta 16:9; iki kat yoğun ekranda da net. */
const COVER_WIDTH = 480;
const COVER_HEIGHT = 270;

export type SharedCollection = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  allow_embed: boolean;
  /** Koleksiyon kapağının dosyası (AC-8.2.3-01); paylaşım kartı okur. */
  cover_path: string | null;
};

export type SharedProduct = {
  id: string;
  name: string;
  summary: string | null;
  /** Olgunluk etiketi; arşivlenen üründe "Arşiv" (AC-8.1.1-03). */
  badge: string | null;
  /** Küçültülmüş kapak, `data:` adresi olarak; yoksa ya da okunamadıysa `null`. */
  cover: string | null;
};

function read_failure(scope: string, error: { code?: string; message?: string }): Result<never> {
  console.error(`[collection] ${scope}:`, error.code, error.message);
  return fail(COLLECTION_LOAD_FAILED);
}

export async function get_shared_collection(
  slug: string,
): Promise<Result<SharedCollection | null>> {
  if (!SLUG_PATTERN.test(slug)) return ok(null);
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_collections")
    .select("id, slug, title, description, allow_embed, cover_path")
    .eq("slug", slug)
    .maybeSingle();
  if (error) return read_failure("public_collections", error);
  if (!data?.id || !data.slug || !data.title) return ok(null);
  return ok({
    id: data.id,
    slug: data.slug,
    title: data.title,
    description: data.description,
    allow_embed: data.allow_embed === true,
    cover_path: data.cover_path,
  });
}

/**
 * Koleksiyon kapağı, küçültülüp `data:` adresi olarak (ürün kapaklarıyla aynı yol). Okunamazsa
 * `null`: kart ürün kapaklarıyla çizilir. Çağıran kapağı `get_shared_collection`'dan almalıdır;
 * görünüm yalnız yayındaki koleksiyonu döndürür.
 */
export async function read_collection_cover_data(cover_path: string): Promise<string | null> {
  const supabase = await createClient();
  const url = (await sign_collection_covers(supabase, [cover_path])).get(cover_path);
  return url ? to_data_url(url) : null;
}

/**
 * Koleksiyon sırasıyla ilk `limit` ürün ve toplam sayı. `published_only` arşivlenen ürünleri sınır
 * uygulanmadan önce eler: gömme yalnızca yayındaki ürünleri gösterir (AC-8.2.3-03).
 */
export async function list_shared_products(
  collection_id: string,
  limit: number,
  { published_only = false }: { published_only?: boolean } = {},
): Promise<Result<{ total: number; products: SharedProduct[] }>> {
  const supabase = await createClient();
  let query = supabase
    .schema("marketplace")
    .from("public_collection_products")
    .select("product_id", { count: "exact" })
    .eq("collection_id", collection_id);
  if (published_only) query = query.eq("product_status", "published");
  const members = await query.order("position").limit(limit);
  if (members.error) return read_failure("public_collection_products", members.error);
  const ids = members.data.flatMap((row) => row.product_id ?? []);
  if (ids.length === 0) return ok({ total: 0, products: [] });

  const [rows, covers] = await Promise.all([
    supabase
      .schema("marketplace")
      .from("public_products")
      .select("id, name, summary, maturity, status")
      .in("id", ids),
    read_cover_data(supabase, ids),
  ]);
  if (rows.error) return read_failure("public_products", rows.error);
  const by_id = new Map(rows.data.map((row) => [row.id, row]));
  const products = ids.flatMap((id) => {
    const row = by_id.get(id);
    if (!row?.name) return [];
    return {
      id,
      name: row.name,
      summary: row.summary,
      badge: row.status === "archived" ? "Arşiv" : maturity_label(row.maturity),
      cover: covers.get(id) ?? null,
    };
  });
  return ok({ total: members.count ?? products.length, products });
}

function maturity_label(code: string | null): string | null {
  return code !== null && Object.hasOwn(MATURITY_LABELS, code)
    ? MATURITY_LABELS[code as keyof typeof MATURITY_LABELS]
    : null;
}

/**
 * Kapaklar sunucuda okunup küçültülür ve sayfaya gömülür: imzalı adres dışarı çıkmaz, ziyaretçinin
 * tarayıcısı Storage'a istek atmaz. Kapak süstür; okunamayan kapak yer tutucuyla gösterilir.
 */
async function read_cover_data(
  supabase: Supabase,
  ids: readonly string[],
): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("product_id, storage_key")
    .eq("kind", "cover")
    .in("product_id", ids);
  if (error) console.error("[collection] public_product_images:", error.code, error.message);

  const keys = new Map<string, string>();
  for (const row of data ?? []) {
    if (row.product_id && row.storage_key) keys.set(row.product_id, row.storage_key);
  }
  const urls = await signStorageKeys(supabase, [...keys.values()]);
  const covers = await Promise.all(
    [...keys].map(async ([id, key]) => {
      const url = urls.get(key);
      const cover = url ? await to_data_url(url) : null;
      return cover ? ([id, cover] as const) : null;
    }),
  );
  return new Map(covers.filter((cover) => cover !== null));
}

async function to_data_url(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(COVER_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`yanıt ${response.status}`);
    const jpeg = await sharp(await response.arrayBuffer())
      .resize(COVER_WIDTH, COVER_HEIGHT, { fit: "cover" })
      .jpeg({ quality: 72 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch (cause) {
    // İmzalı adres loga yazılmaz.
    console.error("[collection] kapak okunamadı:", cause instanceof Error ? cause.message : cause);
    return null;
  }
}
