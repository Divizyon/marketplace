"use server";

import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { readUnit, unitCategoryCodes } from "@/shared/units/server";
import { DEFAULT_SORT, normalizeSearch } from "./filters";
import { category_label } from "./other-category";
import { HEADER_SEARCH_GROUP_LIMIT, type ShowcasePerson } from "./people-search";
import {
  listPublicCoverUrls,
  listShowcaseCategories,
  searchPublicProfiles,
  withLogoIcons,
} from "./queries";

export type HeaderSearchProduct = {
  id: string;
  slug: string;
  name: string;
  category_label: string;
  cover_url: string | null;
};

export type HeaderSearchResults = {
  query: string;
  products: HeaderSearchProduct[];
  hasMoreProducts: boolean;
  people: ShowcasePerson[];
  hasMorePeople: boolean;
};

const EMPTY_RESULTS = (query = ""): HeaderSearchResults => ({
  query,
  products: [],
  hasMoreProducts: false,
  people: [],
  hasMorePeople: false,
});

/**
 * Üst menüdeki canlı arama (ürünler + kişiler). Ürün araması mevcut `list_public_products` RPC'sini
 * ve seçili birim çerezini kullanır; kişi araması `marketplace.public_profiles` görünümünü RLS
 * altında okur. İki grup ayrı döner; bir grupta geçici hata olursa diğer grup yine gösterilir.
 */
export async function search_header_results(
  rawQuery: string,
): Promise<Result<HeaderSearchResults>> {
  if (typeof rawQuery !== "string") return fail("Arama metni geçersiz.");
  const query = normalizeSearch(rawQuery);
  if (!query) return ok(EMPTY_RESULTS(""));

  const unitCodes = await unitCategoryCodes(await readUnit(null));

  const [productsResult, categoriesResult, peopleResult] = await Promise.all([
    fetchHeaderProducts(query, unitCodes),
    listShowcaseCategories(),
    searchPublicProfiles(query, HEADER_SEARCH_GROUP_LIMIT + 1),
  ]);

  if (!productsResult.ok && !peopleResult.ok) {
    return fail("Arama şu an yapılamıyor.");
  }

  const categoryLabels = new Map(
    (categoriesResult.ok ? categoriesResult.data : []).map((c) => [c.value, c.label]),
  );

  const rawProducts = productsResult.ok ? productsResult.data : [];
  const hasMoreProducts = rawProducts.length > HEADER_SEARCH_GROUP_LIMIT;
  const visibleProducts = rawProducts.slice(0, HEADER_SEARCH_GROUP_LIMIT);
  const coverMapResult =
    visibleProducts.length > 0
      ? await listPublicCoverUrls(visibleProducts.map((p) => p.id))
      : ok(new Map<string, string | null>());
  // Sonuç satırında yalnız ikon var: logo varsa logo, yoksa kapak (T-156).
  const covers = await withLogoIcons(
    coverMapResult.ok ? coverMapResult.data : new Map<string, string | null>(),
  );

  const products: HeaderSearchProduct[] = visibleProducts.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    category_label: category_label(p.category, categoryLabels.get(p.category)),
    cover_url: covers.get(p.id) ?? null,
  }));

  const rawPeople = peopleResult.ok ? peopleResult.data : [];
  const hasMorePeople = rawPeople.length > HEADER_SEARCH_GROUP_LIMIT;
  const people = rawPeople.slice(0, HEADER_SEARCH_GROUP_LIMIT);

  return ok({
    query,
    products,
    hasMoreProducts,
    people,
    hasMorePeople,
  });
}

type HeaderProductRow = {
  id: string;
  slug: string;
  name: string;
  category: string;
};

async function fetchHeaderProducts(
  query: string,
  unitCodes: readonly string[] | null,
): Promise<Result<HeaderProductRow[]>> {
  if (unitCodes && unitCodes.length === 0) return ok([]);

  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("list_public_products", {
    p_query: query,
    p_categories: unitCodes ? [...unitCodes] : [],
    p_maturities: [],
    p_platforms: [],
    p_sources: [],
    p_technologies: [],
    p_sprints: [],
    p_periods: [],
    p_sort: DEFAULT_SORT,
    p_limit: HEADER_SEARCH_GROUP_LIMIT + 1,
    p_offset: 0,
  });

  if (error) {
    console.error("[showcase] search_header_results products:", error.message);
    return fail("Ürünler şu an yüklenemiyor.");
  }

  return ok(
    (data ?? []).flatMap((row) =>
      row.id && row.slug
        ? [
            {
              id: row.id,
              slug: row.slug,
              name: row.name ?? "",
              category: row.category ?? "",
            },
          ]
        : [],
    ),
  );
}
