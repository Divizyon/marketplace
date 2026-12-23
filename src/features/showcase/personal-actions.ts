"use server";

import { createClient } from "@/lib/supabase/server";
import { listPublicCoverUrls, withLogoIcons } from "./queries";

const SLUG = /^[a-z0-9-]{1,120}$/;
/** İki kişisel listenin toplam sınırı (personal-store: 30 + 12). */
const LIMIT = 42;

/**
 * Kişisel listelerdeki ürünlerin ikonları: logo varsa logo, yoksa kapak (T-156). Liste tarayıcıda
 * durur, imzalı adres saklanamaz; bu yüzden liste her açıldığında istenir. Okunamayan ya da
 * vitrinde olmayan ürün sonuçta yer almaz, satır baş harfiyle kalır.
 */
export async function read_personal_icons(slugs: unknown): Promise<Record<string, string>> {
  if (!Array.isArray(slugs)) return {};
  const valid = slugs
    .filter((slug): slug is string => typeof slug === "string" && SLUG.test(slug))
    .slice(0, LIMIT);
  if (valid.length === 0) return {};

  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_products")
    .select("id, slug")
    .in("slug", valid);
  if (error) {
    console.error("[showcase] read_personal_icons:", error.message);
    return {};
  }

  const ids = data.flatMap(({ id }) => (id ? [id] : []));
  const covers = await listPublicCoverUrls(ids);
  const icons = await withLogoIcons(covers.ok ? covers.data : new Map(ids.map((id) => [id, null])));
  return Object.fromEntries(
    data.flatMap(({ id, slug }) => {
      const url = id ? icons.get(id) : null;
      return slug && url ? [[slug, url]] : [];
    }),
  );
}
