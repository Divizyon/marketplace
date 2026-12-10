"use server";

import { fail, ok, type Result } from "@/shared/result";
import { parseShowcaseQuery } from "./filters";
import { listPublicCoverUrls, listPublishedProducts, listShowcaseFilterOptions } from "./queries";
import type { FilterOptions, ShowcasePage, ShowcaseQuery } from "./types";

export type ShowcaseGridData = {
  options: FilterOptions;
  query: ShowcaseQuery;
  result: Result<ShowcasePage>;
  covers: Map<string, string | null>;
};

/** Vitrin okumasının sonucu istemciye döner, böylece başarısız istek gezinmeyi düşürmez. */
export async function load_showcase_grid(search: string): Promise<Result<ShowcaseGridData>> {
  if (typeof search !== "string") return fail("Arama ve filtre adresi geçersiz.");

  const options = await listShowcaseFilterOptions();
  if (!options.ok) return options;

  const params = new URLSearchParams(search);
  const raw = Object.fromEntries(
    [...new Set(params.keys())].map((key) => [key, params.getAll(key)]),
  );
  const query = parseShowcaseQuery(raw, options.data);
  const result = await listPublishedProducts(query, options.data.platform);
  const cover_result = result.ok
    ? await listPublicCoverUrls(result.data.products.map((product) => product.id))
    : null;

  return ok({
    options: options.data,
    query,
    result,
    covers: cover_result?.ok ? cover_result.data : new Map(),
  });
}
