import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductSourceRow } from "./types";

const { data, pending, env, notify } = vi.hoisted(() => ({
  data: {
    authorize_request: vi.fn(),
    finish_request: vi.fn(),
    list_products: vi.fn(),
    get_product: vi.fn(),
    list_maturity_history: vi.fn(),
  },
  pending: [] as Promise<unknown>[],
  env: { PROGRAM_API_SLACK_WEBHOOK_URL: "https://hooks.example/test" as string | undefined },
  notify: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./data-source", async (original) => ({
  ...(await original<typeof import("./data-source")>()),
  rpc_data_source: data,
}));
const REQUEST_ID = 9001;
vi.mock("./notify", () => ({ notify_server_error: notify }));
vi.mock("@/lib/env", () => ({ optionalServerEnv: () => env }));
vi.mock("next/server", () => ({
  after: (fn: () => Promise<unknown>) => pending.push(fn()),
}));

import { InvalidKeyError } from "./data-source";
import {
  get_maturity_history,
  get_product,
  list_maturity_levels,
  list_products,
} from "./endpoints";

const KEY = "test-anahtar";
const ID = "7c1e2b40-9a3d-4f1e-8b2c-1d5e6f7a8b90";
const BASE = "https://marketplace.example/api/v1";

const ROW: ProductSourceRow = {
  id: ID,
  name: "Stilağı",
  summary: "Kombin öneren uygulama",
  category: "mobile",
  platform: "web",
  source: "sprint_case",
  slug: "stilagi",
  status: "published",
  updated_at: "2026-12-10T14:02:11+00:00",
  published_at: "2026-12-08T09:30:00+00:00",
  first_published_log_at: "2026-12-08T09:30:00+00:00",
  last_unpublished_log_at: null,
  is_past_period: false,
  maturity: "beta",
  sprint_id: 7,
  sprint_name: "Sprint 7",
};

function req(path: string, auth: string | null = `Bearer ${KEY}`) {
  return new Request(`${BASE}${path}`, { headers: auth ? { authorization: auth } : {} });
}

async function settle() {
  await Promise.all(pending.splice(0));
}

function row_id(n: number) {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

beforeEach(() => {
  vi.clearAllMocks();
  pending.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  data.authorize_request.mockResolvedValue({
    outcome: "allowed",
    request_id: REQUEST_ID,
    rate_limit_error: null,
  });
  data.finish_request.mockResolvedValue(undefined);
  data.list_products.mockResolvedValue({ total: 1, rows: [ROW] });
  data.get_product.mockResolvedValue(ROW);
  data.list_maturity_history.mockResolvedValue([]);
});

describe("GET /api/v1/products", () => {
  it("AC-5.1.1-01: 200 ile sözleşmedeki liste biçimini döndürür", async () => {
    const res = await list_products(req("/products"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body).toMatchObject({ page: 1, page_size: 100, total: 1, next_page: null });
    expect(body.data[0]).toMatchObject({
      id: ID,
      url: "https://marketplace.example/showcase/stilagi",
      maturity: { id: "beta", name: "Beta" },
      sprint: { id: "7", name: "Sprint 7", period: null },
      team: null,
    });
  });

  it("AC-5.1.1-02: taslak ve incelemedeki ürünler yanıta girmez", async () => {
    data.list_products.mockResolvedValue({
      total: 3,
      rows: [
        ROW,
        { ...ROW, id: row_id(2), status: "draft" },
        { ...ROW, id: row_id(3), status: "pending_review" },
      ],
    });
    const body = await (await list_products(req("/products"))).json();
    expect(body.data.map((p: { id: string }) => p.id)).toEqual([ID]);
  });

  it("AC-5.1.1-03: 100'lük sayfalama; offset, total ve next_page doğru", async () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ ...ROW, id: row_id(i + 101) }));
    data.list_products.mockResolvedValue({ total: 250, rows });
    const res = await list_products(req("/products?page=2&page_size=100"));
    const body = await res.json();
    expect(data.list_products).toHaveBeenCalledWith(KEY, {
      since: null,
      limit: 100,
      offset: 100,
    });
    expect(body).toMatchObject({ page: 2, page_size: 100, total: 250, next_page: 3 });
    expect(body.data).toHaveLength(100);
  });

  it("AC-5.1.1-03: son sayfada next_page null", async () => {
    data.list_products.mockResolvedValue({ total: 250, rows: [ROW] });
    const body = await (await list_products(req("/products?page=3"))).json();
    expect(body.next_page).toBeNull();
  });

  it("AC-5.1.1-04: geçersiz page_size 400 döner, veri okunmaz", async () => {
    const res = await list_products(req("/products?page_size=500"));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_parameter");
    expect(data.list_products).not.toHaveBeenCalled();
  });

  it("AC-5.1.1-05: aynı sorgu tekrar çalışınca aynı kayıtlar aynı kimliklerle, tekrarsız döner", async () => {
    data.list_products.mockResolvedValue({ total: 2, rows: [ROW, { ...ROW, id: row_id(2) }] });
    const first = await (await list_products(req("/products?since=2026-12-10T00:00:00Z"))).json();
    const second = await (await list_products(req("/products?since=2026-12-10T00:00:00Z"))).json();
    expect(second).toEqual(first);
    const ids = first.data.map((p: { id: string }) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("AC-5.1.3-01: since UTC olarak veri kaynağına iletilir", async () => {
    await list_products(req("/products?since=2026-12-10T03:00:00%2B03:00"));
    expect(data.list_products).toHaveBeenCalledWith(KEY, {
      since: "2026-12-10T00:00:00.000Z",
      limit: 100,
      offset: 0,
    });
  });

  it("AC-5.1.2-04 / AC-5.2.2-03: olgunluk ya da ekip/sprint değişen ürün since sorgusunda güncel hâliyle döner", async () => {
    data.list_products.mockResolvedValue({
      total: 1,
      rows: [
        {
          ...ROW,
          maturity: "live",
          sprint_id: 8,
          sprint_name: "Sprint 8",
          team_id: "tm_014",
          team_name: "Kuzey",
          team_is_active: false,
          updated_at: "2026-12-11T08:00:00+00:00",
        },
      ],
    });
    const body = await (await list_products(req("/products?since=2026-12-10T00:00:00Z"))).json();
    expect(body.data[0]).toMatchObject({
      maturity: { id: "live", name: "Yayında" },
      sprint: { id: "8" },
      team: { id: "tm_014", is_active: false },
      updated_at: "2026-12-11T08:00:00.000Z",
    });
  });

  it("AC-5.1.3-02: kaldırılan ürün since sorgusunda unpublished olarak döner", async () => {
    data.list_products.mockResolvedValue({
      total: 1,
      rows: [
        { ...ROW, status: "unpublished", last_unpublished_log_at: "2026-12-11T08:00:00+00:00" },
      ],
    });
    const body = await (await list_products(req("/products?since=2026-12-10T00:00:00Z"))).json();
    expect(body.data[0]).toMatchObject({
      status: "unpublished",
      is_active: false,
      unpublished_at: "2026-12-11T08:00:00.000Z",
    });
  });

  it("AC-5.1.3-03: bozuk since 400 döner", async () => {
    const res = await list_products(req("/products?since=2026-12-10"));
    expect(res.status).toBe(400);
    expect(data.list_products).not.toHaveBeenCalled();
  });
});

describe("GET /api/v1/products/{id}", () => {
  it("AC-5.1.1-01: tek ürünü 17 alanla döndürür", async () => {
    const res = await get_product(req(`/products/${ID}`), ID);
    expect(res.status).toBe(200);
    expect(Object.keys(await res.json())).toHaveLength(17);
  });

  it("AC-5.1.1-04: ürün yoksa, kimlik geçersizse ya da hiç yayımlanmadıysa 404", async () => {
    data.get_product.mockResolvedValueOnce(null);
    expect((await get_product(req(`/products/${ID}`), ID)).status).toBe(404);
    expect((await get_product(req("/products/abc"), "abc")).status).toBe(404);
    data.get_product.mockResolvedValueOnce({ ...ROW, status: "draft" });
    expect((await get_product(req(`/products/${ID}`), ID)).status).toBe(404);
    data.get_product.mockResolvedValueOnce({
      ...ROW,
      status: "unpublished",
      first_published_log_at: null,
      published_at: null,
    });
    expect((await get_product(req(`/products/${ID}`), ID)).status).toBe(404);
  });
});

describe("olgunluk uç noktaları", () => {
  it("AC-5.1.2-02: GET /api/v1/maturity-levels sabit ölçeği döndürür", async () => {
    const res = await list_maturity_levels(req("/maturity-levels"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.map((l: { id: string; name: string }) => [l.id, l.name])).toEqual([
      ["demo", "Demo"],
      ["beta", "Beta"],
      ["live", "Yayında"],
      ["stopped", "Durduruldu"],
    ]);
  });

  it("AC-5.1.2-03: olgunluk geçmişi eskiden yeniye, değiştiren kişi olmadan döner", async () => {
    data.list_maturity_history.mockResolvedValue([
      {
        previous_maturity: "demo",
        new_maturity: "beta",
        changed_at: "2026-12-09T16:20:00+00:00",
        is_baseline: false,
      },
      {
        previous_maturity: null,
        new_maturity: "demo",
        changed_at: "2026-12-01T10:00:00+00:00",
        is_baseline: false,
      },
    ]);
    const res = await get_maturity_history(req(`/products/${ID}/maturity-history`), ID);
    expect(await res.json()).toEqual({
      product_id: ID,
      history: [
        { from: null, to: "demo", changed_at: "2026-12-01T10:00:00.000Z", is_estimated: false },
        { from: "demo", to: "beta", changed_at: "2026-12-09T16:20:00.000Z", is_estimated: false },
      ],
    });
  });

  it("AC-5.1.2-03: yayımlanmamış ürünün geçmişi 404", async () => {
    data.get_product.mockResolvedValue({ ...ROW, status: "pending_review" });
    const res = await get_maturity_history(req(`/products/${ID}/maturity-history`), ID);
    expect(res.status).toBe(404);
    expect(data.list_maturity_history).not.toHaveBeenCalled();
  });
});

describe("güvenlik ve izleme (T-082)", () => {
  it("AC-5.1.4-01: anahtar yoksa ya da Bearer değilse 401; DB'ye gidilmez, sunucu loguna düşer", async () => {
    for (const auth of [null, "Basic abc", "Bearer", "Bearer "]) {
      const res = await list_products(req("/products", auth));
      expect(res.status, String(auth)).toBe(401);
    }
    await settle();
    expect(data.authorize_request).not.toHaveBeenCalled();
    expect(data.finish_request).not.toHaveBeenCalled();
    expect(data.list_products).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      "[program-api] unauthorized:",
      "GET /api/v1/products",
      "missing_token",
    );
  });

  it("AC-5.1.4-01: geçersiz ya da iptal edilmiş anahtar 401; kayıt yazılmaz, sunucu loguna düşer", async () => {
    data.authorize_request.mockResolvedValue({ outcome: "unauthorized" });
    const res = await list_products(req("/products"));
    expect(res.status).toBe(401);
    await settle();
    expect(data.list_products).not.toHaveBeenCalled();
    expect(data.finish_request).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      "[program-api] unauthorized:",
      "GET /api/v1/products",
      "invalid_key",
    );
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(KEY);
  });

  it("AC-5.1.4-01: anahtar düz haliyle, yol ve yöntemle tek RPC'ye gider; hash DB'de hesaplanır", async () => {
    await list_products(req("/products"));
    expect(data.authorize_request).toHaveBeenCalledWith(KEY, {
      path: "/api/v1/products",
      method: "GET",
    });
    expect(data.list_products).toHaveBeenCalledWith(KEY, expect.anything());
  });

  it("AC-5.1.4-01: okuma RPC'si anahtarı reddederse (28000) 401, bildirim yok, anahtar loglanmaz", async () => {
    data.list_products.mockRejectedValue(new InvalidKeyError("api_list_products"));
    const res = await list_products(req("/products"));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "unauthorized", message: "Geçerli bir API anahtarı gerekli." },
    });
    await settle();
    expect(notify).not.toHaveBeenCalled();
    expect(data.finish_request).toHaveBeenCalledWith(KEY, {
      request_id: REQUEST_ID,
      status: 401,
      error: null,
    });
    expect(console.error).toHaveBeenCalledWith(
      "[program-api] unauthorized:",
      "GET /api/v1/products",
      "revoked_key",
    );
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(KEY);
  });

  it("AC-5.1.4-01: anahtar doğrulanamazsa istek geçmez (fail-closed), 500 ve bildirim", async () => {
    data.authorize_request.mockRejectedValue(new Error("db down"));
    const res = await list_products(req("/products"));
    expect(res.status).toBe(500);
    await settle();
    expect(data.list_products).not.toHaveBeenCalled();
    expect(data.finish_request).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith("GET /api/v1/products", "https://hooks.example/test");
  });

  it("AC-5.1.4-02: sınır aşılınca 429 ve Retry-After; kayıt RPC'de yazıldı", async () => {
    data.authorize_request.mockResolvedValue({
      outcome: "limited",
      request_id: REQUEST_ID,
      retry_after: 42,
    });
    const res = await list_products(req("/products"));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("42");
    await settle();
    expect(data.list_products).not.toHaveBeenCalled();
    expect(data.finish_request).not.toHaveBeenCalled();
  });

  it("AC-5.1.4-02: sayaç yazılamazsa istek geçer (fail-open) ve hata kaydedilir", async () => {
    data.authorize_request.mockResolvedValue({
      outcome: "allowed",
      request_id: REQUEST_ID,
      rate_limit_error: "counter down",
    });
    const res = await list_products(req("/products"));
    expect(res.status).toBe(200);
    await settle();
    expect(data.finish_request).toHaveBeenCalledWith(KEY, {
      request_id: REQUEST_ID,
      status: 200,
      error: "rate_limit_unavailable: counter down",
    });
  });

  it("AC-5.1.4-03: geçerli anahtarlı istek kaydın durum koduyla kapatılır", async () => {
    await list_products(req("/products"));
    await settle();
    expect(data.finish_request).toHaveBeenCalledWith(KEY, {
      request_id: REQUEST_ID,
      status: 200,
      error: null,
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it("AC-5.1.4-03: 500 kaydedilir, bildirim üretir ve iç hata metni yanıta yazılmaz", async () => {
    data.list_products.mockRejectedValue(new Error("api_list_products: relation missing"));
    const res = await list_products(req("/products"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("relation");
    await settle();
    expect(data.finish_request).toHaveBeenCalledWith(KEY, {
      request_id: REQUEST_ID,
      status: 500,
      error: "api_list_products: relation missing",
    });
    expect(notify).toHaveBeenCalledWith("GET /api/v1/products", "https://hooks.example/test");
  });

  it("AC-5.1.4-03: kayıt kapatılamazsa yanıt etkilenmez, hata console'a düşer", async () => {
    data.finish_request.mockRejectedValue(new Error("log down"));
    const res = await list_products(req("/products"));
    expect(res.status).toBe(200);
    await settle();
    expect(console.error).toHaveBeenCalledWith(
      "[program-api] request_log_failed:",
      "GET /api/v1/products",
      "log down",
    );
  });

  it("AC-5.1.4-04: yanıtta gerekçe, destek e-postası, üye ve değiştiren bilgisi yoktur", async () => {
    data.get_product.mockResolvedValue({
      ...ROW,
      rejection_reason: "gizli",
      unpublish_reason: "gizli",
      support_email: "destek@example.com",
      member_user_ids: [row_id(1)],
    } as ProductSourceRow);
    const text = await (await get_product(req(`/products/${ID}`), ID)).text();
    for (const s of ["gizli", "destek@", "member", row_id(1)]) expect(text).not.toContain(s);
  });
});
