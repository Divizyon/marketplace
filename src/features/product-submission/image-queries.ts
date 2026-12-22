import "server-only";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { fail, ok, type Result } from "@/shared/result";
import type { ImageKind, ProductImageView } from "./image-types";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type ImageRow = { id: string; kind: string; position: number; storage_key: string };

/**
 * Ürünün görselleri, düzenleme ekranındaki önizleme için (kapak önce, galeri sırayla).
 * Oturumla çalışır (RLS). Yetki çağıranda denetlenir: sayfa önce `requireProductMember` çağırır;
 * imzalı URL bu kontrolden sonra üretilir (ADR v8 §4.3 · önizlemede yetki).
 */
export async function listProductImages(productId: string): Promise<Result<ProductImageView[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_images")
    .select("id, kind, position, storage_key")
    .eq("product_id", productId)
    .order("position", { ascending: true });
  if (error) {
    console.error("[product-submission] listProductImages:", error.message);
    return fail("Görseller şu an yüklenemiyor.");
  }
  const rows = [...data].sort(byKindThenPosition);
  return ok(await toImageViews(supabase, rows));
}

/**
 * Kayıtlı satırları imzalı URL'lerle ekran modeline çevirir. URL üretilemezse `url: null`.
 * İmzalama ortak yardımcıda (`shared/product-images`, T-056); yetki çağıranda denetlenir.
 */
export async function toImageViews(
  supabase: SupabaseClient,
  rows: ImageRow[],
): Promise<ProductImageView[]> {
  if (rows.length === 0) return [];
  const urls = await signStorageKeys(
    supabase,
    rows.map((r) => r.storage_key),
  );
  return rows.map((r) => ({
    id: r.id,
    // kind: check kısıtlı kolon, üretilen tipte string (docs/kararlar.md · B-16).
    kind: r.kind as ImageKind,
    position: r.position,
    url: urls.get(r.storage_key) ?? null,
  }));
}

/** `toRevisionImageViews` kullanıcının oturumuyla (sayfa bileşenleri için). */
export async function listRevisionImageViews(
  images: readonly { storage_key: string; kind: ImageKind; position: number }[],
): Promise<ProductImageView[]> {
  return toRevisionImageViews(await createClient(), images);
}

/**
 * Revizyon listesini (T-008) imzalı URL'lerle ekran modeline çevirir. Revizyondaki dosyanın satırı
 * yoktur; kimlik olarak `storage_key` kullanılır. Ürün ekibi klasördeki bütün dosyaları okuyabilir
 * (`can_read_product_image`); yetki çağıranda `requireProductMember` ile denetlenir.
 */
export async function toRevisionImageViews(
  supabase: SupabaseClient,
  images: readonly { storage_key: string; kind: ImageKind; position: number }[],
): Promise<ProductImageView[]> {
  if (images.length === 0) return [];
  const urls = await signStorageKeys(
    supabase,
    images.map((i) => i.storage_key),
  );
  return images.map((i) => ({
    id: i.storage_key,
    kind: i.kind,
    position: i.position,
    url: urls.get(i.storage_key) ?? null,
  }));
}

/** Kapak, galeri, logo; bilinmeyen tür en sonda. */
const KIND_ORDER: Record<string, number> = { cover: 0, gallery: 1, logo: 2 };

function byKindThenPosition(a: ImageRow, b: ImageRow): number {
  if (a.kind !== b.kind) return (KIND_ORDER[a.kind] ?? 3) - (KIND_ORDER[b.kind] ?? 3);
  return a.position - b.position;
}
