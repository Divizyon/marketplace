import "server-only";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories } from "@/shared/units/server";
import { OTHER_CATEGORY_LABEL } from "./other-category";

/** Detaylı açıklama alt sınırı (AC-1.1.1-01: 300–3.000 karakter); bunun altı "kısa" sayılır. */
export const SHORT_DESCRIPTION_MAX_LENGTH = 300;

const ROW_LIMIT = 5000;

export type MissingKey = "no_maturity" | "other_category" | "no_cover" | "short_description";
export type MissingProduct = { slug: string; name: string };
export type MissingRow = { key: MissingKey; label: string; products: MissingProduct[] };

type ProductInput = {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  maturity: string | null;
  description: string | null;
};

/** Eksik bilgi satırları; `coverIds` kapağı olan ürünlerdir, `otherCodes` "Diğer" kategori kodları. */
export function computeMissingInfo(
  products: readonly ProductInput[],
  coverIds: ReadonlySet<string>,
  otherCodes: ReadonlySet<string>,
): MissingRow[] {
  const pick = (test: (p: ProductInput) => boolean) =>
    products.filter(test).map(({ slug, name }) => ({ slug, name }));
  return [
    { key: "no_maturity", label: "Olgunluğu boş", products: pick((p) => !p.maturity) },
    {
      key: "other_category",
      label: "Kategorisi Diğer",
      products: pick((p) => otherCodes.has(p.category ?? "")),
    },
    { key: "no_cover", label: "Kapak görseli yok", products: pick((p) => !coverIds.has(p.id)) },
    {
      key: "short_description",
      label: `Açıklaması kısa (${SHORT_DESCRIPTION_MAX_LENGTH} karakterden az)`,
      products: pick((p) => (p.description ?? "").trim().length < SHORT_DESCRIPTION_MAX_LENGTH),
    },
  ];
}

/**
 * "Eksik bilgiler" kartının verisi. Yalnız Program Ekibi görür: yetki sunucuda `lib/auth` ile
 * denetlenir ve yetkisizse hiçbir veri okunmaz (`null`). Oturumsuz ziyaretçi sayfayı görmeye devam
 * eder, bu yüzden yönlendiren `isProgramTeam` değil `canViewProgramPanel` kullanılır.
 */
export async function loadMissingInfo(): Promise<Result<MissingRow[]> | null> {
  if (!(await canViewProgramPanel())) return null;

  const db = (await createClient()).schema("marketplace");
  const [products, covers, categories] = await Promise.all([
    db
      .from("public_products")
      .select("id, slug, name, category, maturity, description")
      .eq("status", "published")
      .order("name")
      .limit(ROW_LIMIT),
    db.from("public_product_images").select("product_id").eq("kind", "cover").limit(ROW_LIMIT),
    listUnitCategories(),
  ]);
  // Kategori listesi okunamazsa "Diğer" satırı sessizce 0 göstermesin.
  if (products.error || covers.error || !categories.ok) {
    console.error(
      "[showcase] loadMissingInfo:",
      (products.error ?? covers.error)?.message ?? "kategori listesi okunamadı",
    );
    return fail("Eksik bilgiler şu an yüklenemiyor.");
  }

  const rows = (products.data ?? []).flatMap((p) =>
    p.id && p.slug ? [{ ...p, id: p.id, slug: p.slug, name: p.name ?? p.slug }] : [],
  );
  const coverIds = new Set(
    (covers.data ?? []).flatMap((c) => (c.product_id ? [c.product_id] : [])),
  );
  const otherCodes = new Set(
    categories.data.filter((c) => c.label === OTHER_CATEGORY_LABEL).map((c) => c.code),
  );
  return ok(computeMissingInfo(rows, coverIds, otherCodes));
}
