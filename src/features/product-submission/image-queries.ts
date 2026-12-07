import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { IMAGE_BUCKET } from "./image-rules";
import type { ImageKind, ProductImageView } from "./image-types";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Önizleme imzalı URL'sinin ömrü (ADR v8 §4.3: kısa tutulur, önbellek bu süreyi aşmaz).
 * shortcut: ADR somut süre vermiyor; 5 dk varsayım, Tech Lead'e soruldu. Değişirse yalnızca bu sabit değişir.
 */
export const SIGNED_URL_TTL_SECONDS = 5 * 60;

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

/** Kayıtlı satırları imzalı URL'lerle ekran modeline çevirir. URL üretilemezse `url: null`. */
export async function toImageViews(
  supabase: SupabaseClient,
  rows: ImageRow[],
): Promise<ProductImageView[]> {
  if (rows.length === 0) return [];
  const { data, error } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrls(
    rows.map((r) => r.storage_key),
    SIGNED_URL_TTL_SECONDS,
  );
  if (error) console.error("[product-submission] createSignedUrls:", error.message);
  const urls = new Map((data ?? []).map((d) => [d.path, d.error ? null : d.signedUrl]));
  return rows.map((r) => ({
    id: r.id,
    // kind: check kısıtlı kolon, üretilen tipte string (docs/kararlar.md · B-16).
    kind: r.kind as ImageKind,
    position: r.position,
    url: urls.get(r.storage_key) ?? null,
  }));
}

function byKindThenPosition(a: ImageRow, b: ImageRow): number {
  if (a.kind !== b.kind) return a.kind === "cover" ? -1 : 1;
  return a.position - b.position;
}
