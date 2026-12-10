"use server";

import { fail, ok, type Result } from "@/shared/result";
import { parseShowcaseQuery, parseUncheckedShowcaseQuery, sameFilters } from "./filters";
import {
  fetchPublishedRows,
  listPublicCoverUrls,
  listShowcaseFilterOptions,
  toShowcasePage,
  type PublishedRow,
} from "./queries";
import type { FilterOptions, ShowcasePage, ShowcaseQuery } from "./types";

export type ShowcaseGridData = {
  options: FilterOptions;
  query: ShowcaseQuery;
  result: Result<ShowcasePage>;
  covers: Map<string, string | null>;
};

type RowsAndCovers = {
  rows: Result<PublishedRow[]>;
  covers: Map<string, string | null>;
};

/** Liste satırları ve o satırların kapakları: kapak sorgusu satırlar gelir gelmez başlar. */
async function loadRowsAndCovers(query: ShowcaseQuery): Promise<RowsAndCovers> {
  const rows = await fetchPublishedRows(query);
  if (!rows.ok) return { rows, covers: new Map() };
  const ids = toShowcasePage(rows.data).products.map((product) => product.id);
  const covers = await listPublicCoverUrls(ids);
  return { rows, covers: covers.ok ? covers.data : new Map() };
}

/**
 * Vitrin okumasının sonucu istemciye döner, böylece başarısız istek gezinmeyi düşürmez.
 *
 * Hız (AC-3.4.2-02, TS-F3.4-012): filtre sözlükleri ile liste + kapak sorguları aynı anda başlar.
 * Liste, sözlüğü beklemeden okunan seçimle sorgulanır; sözlük gelince seçim doğrulanır. Adresteki
 * her değer sözlükte varsa (olağan durum) sonuç olduğu gibi kullanılır. Bilinmeyen bir değer
 * atıldıysa liste doğrulanmış seçimle yeniden sorgulanır: ekranda yine yalnız doğrulanmış seçimin
 * sonucu görünür.
 */
export async function load_showcase_grid(search: string): Promise<Result<ShowcaseGridData>> {
  if (typeof search !== "string") return fail("Arama ve filtre adresi geçersiz.");

  const params = new URLSearchParams(search);
  const raw = Object.fromEntries(
    [...new Set(params.keys())].map((key) => [key, params.getAll(key)]),
  );

  const unchecked = parseUncheckedShowcaseQuery(raw);
  const early = unchecked ? loadRowsAndCovers(unchecked) : null;
  // Sözlük hatasında erken sorgunun reddi sahipsiz kalmasın (fetch hataları Result döner; önlem).
  early?.catch(() => undefined);

  const options = await listShowcaseFilterOptions();
  if (!options.ok) return options;

  const query = parseShowcaseQuery(raw, options.data);
  const loaded =
    early && unchecked && sameFilters(unchecked, query)
      ? await early
      : await loadRowsAndCovers(query);

  return ok({
    options: options.data,
    query,
    result: loaded.rows.ok
      ? ok(toShowcasePage(loaded.rows.data, options.data.platform))
      : loaded.rows,
    covers: loaded.covers,
  });
}
