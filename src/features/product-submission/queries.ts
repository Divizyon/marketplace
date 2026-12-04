import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import type { ProductFormOptions, SelectOption } from "./types";

/**
 * Kayıt formunun seçenekleri (AC-1.1.1-02). Değerler koda yazılmaz; marketplace sözlük tablolarından
 * ve partners tablosundan okunur. Okuma kalıbı: showcase/queries.ts.
 */
export async function listProductFormOptions(): Promise<Result<ProductFormOptions>> {
  const supabase = await createClient();
  const db = supabase.schema("marketplace");
  const dictionary = (table: "categories" | "platforms" | "sources" | "technologies") =>
    db.from(table).select("code, label").order("position");

  const [categories, platforms, sources, technologies, partners] = await Promise.all([
    dictionary("categories"),
    dictionary("platforms"),
    dictionary("sources"),
    dictionary("technologies"),
    db.from("partners").select("id, name").order("name"),
  ]);

  const failed = [categories, platforms, sources, technologies, partners].find((r) => r.error);
  if (failed?.error) {
    console.error("[product-submission] listProductFormOptions:", failed.error.message);
    return fail("Form seçenekleri şu an yüklenemiyor.");
  }

  const toOptions = (rows: { code: string; label: string }[] | null): SelectOption[] =>
    (rows ?? []).map((r) => ({ value: r.code, label: r.label }));

  return ok({
    categories: toOptions(categories.data),
    platforms: toOptions(platforms.data),
    sources: toOptions(sources.data),
    technologies: toOptions(technologies.data),
    partners: (partners.data ?? []).map((p) => ({ value: p.id, label: p.name })),
  });
}
