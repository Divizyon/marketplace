import "server-only";
import { error_body, handle_program_api, json } from "./handler";
import { is_exposed, to_api_maturity_history, to_api_product } from "./mapper";
import { MATURITY_LEVELS } from "./maturity";
import { is_product_id, parse_list_params } from "./schemas";

const NOT_FOUND = error_body("not_found", "Ürün bulunamadı.");

/**
 * GET /api/v1/products (T-079, T-081). Sıralama ve kapsam RPC'dedir: yalnızca en az bir kez
 * yayımlanmış, silinmemiş `published` / `archived` / `unpublished` ürünler; `created_at, id`
 * sırasıyla (kararlı). `since` verilirse `updated_at > since`. Her ürün bir kez, güncel hâliyle.
 */
export function list_products(request: Request): Promise<Response> {
  return handle_program_api(request, "GET /api/v1/products", async ({ key_hash, data }) => {
    const url = new URL(request.url);
    const parsed = parse_list_params(url.searchParams);
    if (!parsed.ok) return json(400, error_body("invalid_parameter", parsed.message));
    const { page, page_size, since } = parsed.value;

    const { total, rows } = await data.list_products(key_hash, {
      since,
      limit: page_size,
      offset: (page - 1) * page_size,
    });
    return json(200, {
      data: rows.filter(is_exposed).map((row) => to_api_product(row, url.origin)),
      page,
      page_size,
      total,
      next_page: page * page_size < total ? page + 1 : null,
    });
  });
}

/** GET /api/v1/products/{id} (T-079). Yoksa ya da hiç yayımlanmadıysa 404. */
export function get_product(request: Request, id: string): Promise<Response> {
  return handle_program_api(request, "GET /api/v1/products/{id}", async ({ key_hash, data }) => {
    if (!is_product_id(id)) return json(404, NOT_FOUND);
    const row = await data.get_product(key_hash, id);
    if (!row || !is_exposed(row)) return json(404, NOT_FOUND);
    return json(200, to_api_product(row, new URL(request.url).origin));
  });
}

/** GET /api/v1/products/{id}/maturity-history (T-080). Eskiden yeniye; değiştiren gönderilmez. */
export function get_maturity_history(request: Request, id: string): Promise<Response> {
  return handle_program_api(
    request,
    "GET /api/v1/products/{id}/maturity-history",
    async ({ key_hash, data }) => {
      if (!is_product_id(id)) return json(404, NOT_FOUND);
      const row = await data.get_product(key_hash, id);
      if (!row || !is_exposed(row)) return json(404, NOT_FOUND);
      const rows = await data.list_maturity_history(key_hash, id);
      return json(200, { product_id: id, history: to_api_maturity_history(rows) });
    },
  );
}

/** GET /api/v1/maturity-levels (T-080). Sabit sözlük. */
export function list_maturity_levels(request: Request): Promise<Response> {
  return handle_program_api(request, "GET /api/v1/maturity-levels", async () =>
    json(200, { data: MATURITY_LEVELS }),
  );
}
