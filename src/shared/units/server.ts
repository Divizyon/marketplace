import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import { PUBLIC_CACHE_LIFE, SHOWCASE_TAGS } from "@/shared/cache/tags";
import { fail, ok, type Result } from "@/shared/result";
import { UNIT_COOKIE, resolveUnit, type UnitCode } from "./units";

/** Seçili birim (adres, yoksa çerez). Çerez okuduğu için <Suspense> içinde çağrılır. */
export async function readUnit(
  param: string | string[] | null | undefined,
): Promise<UnitCode | null> {
  const jar = await cookies();
  return resolveUnit(param, jar.get(UNIT_COOKIE)?.value);
}

/** Kategori sözlüğü satırı, birimi ve aktifliğiyle. */
export type UnitCategory = {
  code: string;
  label: string;
  /** `categories.unit`; migration uygulanmadan önce null. */
  unit: string | null;
  isActive: boolean;
};

// TODO(db:types): divizyon-veri #306 dev'e uygulanıp `npm run db:types` çalışınca bu dar tip ve
// `as unknown as` kalkar; `categories.unit` ve `is_active` üretilmiş tiplerde henüz yok.
type CategoryRow = {
  code: string;
  label: string;
  unit?: string | null;
  is_active?: boolean | null;
};

/**
 * Kategoriler global sırayla (`position`: birim sırasına göre ardışık, pasifler sonda). Pasifler de
 * döner; listeyi gösteren süzer (formda kayıtlı pasif değer korunur). Migration henüz yoksa (kolon
 * hatası) sözlük birimsiz okunur ve hepsi aktif sayılır: sayfa çalışır, birim süzmesi yapılmaz.
 */
async function readUnitCategoriesCached(): Promise<UnitCategory[]> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(SHOWCASE_TAGS.dictionaries);

  const supabase = await createPublicClient();
  const db = supabase.schema("marketplace");
  const full = (await db
    .from("categories")
    .select("code, label, unit, is_active")
    .order("position")) as unknown as {
    data: CategoryRow[] | null;
    error: { message: string } | null;
  };
  let rows = full.data;
  if (full.error) {
    console.error("[units] listUnitCategories (birimli):", full.error.message);
    const plain = await db.from("categories").select("code, label").order("position");
    if (plain.error) {
      console.error("[units] listUnitCategories:", plain.error.message);
      throw new Error(plain.error.message);
    }
    rows = plain.data;
  }
  return (rows ?? []).map((r) => ({
    code: r.code,
    label: r.label,
    unit: r.unit ?? null,
    isActive: r.is_active ?? true,
  }));
}

export const listUnitCategories = cache(async (): Promise<Result<UnitCategory[]>> => {
  try {
    return ok(await readUnitCategoriesCached());
  } catch {
    return fail("Kategoriler şu an yüklenemiyor.");
  }
});

/**
 * Birimin aktif ve pasif bütün kategori kodları; birim yoksa null (süzme yok). Birimli sözlük
 * okunamazsa da null döner: birim bilinmeden süzmek bütün ürünleri gizlerdi.
 */
export async function unitCategoryCodes(unit: UnitCode | null): Promise<string[] | null> {
  if (!unit) return null;
  const categories = await listUnitCategories();
  if (!categories.ok || categories.data.every((c) => c.unit === null)) return null;
  return categories.data.filter((c) => c.unit === unit).map((c) => c.code);
}
