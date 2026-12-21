// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";
import { P1, SELECTION_ID, VERSION, viewer_item } from "./__fixtures__/selection";

const { db } = vi.hoisted(() => ({ db: { current: null as unknown } }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/shared/product-images/signed-urls", () => ({ signStorageKeys: async () => new Map() }));

import {
  LIVE_STATE_CACHE_CONTROL,
  LIVE_STATE_ERROR_CACHE_CONTROL,
  live_state_response,
} from "./live-state";

const fake = fake_db();
const viewer_row = (version: string, current = false) => ({
  selection_id: SELECTION_ID,
  title: "Demo Day",
  event_date: "2026-12-14",
  phase: current ? "live" : "not_started",
  current_product: current ? viewer_item(1) : null,
  products: current ? [viewer_item(1)] : [],
  remaining_count: current ? 2 : 3,
  version,
});

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
});

describe("live_state_response", () => {
  it("önbellek başlığı sabitleri beklenen değerlerdedir", () => {
    expect(LIVE_STATE_CACHE_CONTROL).toBe("public, s-maxage=2, stale-while-revalidate=2");
    expect(LIVE_STATE_ERROR_CACHE_CONTROL).toBe("no-store");
  });

  it("görünümü sürümle döner; aynı sürümde gövdesiz 304 döner", async () => {
    fake.rows("get_selection_viewer", [viewer_row(VERSION)]);
    const first = await live_state_response(SELECTION_ID, null);
    const etag = first.headers.get("ETag");
    expect(first.status).toBe(200);
    expect(etag).toBe(`"${VERSION}"`);
    expect(first.headers.get("Cache-Control")).toBe("public, s-maxage=2, stale-while-revalidate=2");
    expect(await first.json()).toMatchObject({
      kind: "found",
      view: { title: "Demo Day", event_date: "2026-12-14", phase: "not_started" },
    });

    const second = await live_state_response(SELECTION_ID, etag);
    expect(second.status).toBe(304);
    expect(second.headers.get("Cache-Control")).toBe(
      "public, s-maxage=2, stale-while-revalidate=2",
    );
    expect(await second.text()).toBe("");
  });

  it("sahnede ürün değişince yeni sürüm ve ürün gelir; bağlantı sayım route'una gider (AC-4.3.2-02)", async () => {
    fake.rows("get_selection_viewer", [viewer_row("2026-12-14T10:00:01+00:00", true)]);
    const after = await live_state_response(SELECTION_ID, `"${VERSION}"`);
    expect(after.status).toBe(200);
    expect(await after.json()).toMatchObject({
      view: {
        phase: "live",
        current_product: { product_id: P1, href: `/selections/${SELECTION_ID}/go/${P1}` },
        products: [{ product_id: P1 }],
        remaining_count: 2,
      },
    });
  });

  it("satır yoksa erişime kapalı, biçimsiz kimlikte bulunamadı döner (AC-4.3.2-05)", async () => {
    fake.rows("get_selection_viewer", []);
    const unavailable = await live_state_response(SELECTION_ID, null);
    expect(unavailable.status).toBe(200);
    expect(unavailable.headers.get("Cache-Control")).toBe(
      "public, s-maxage=2, stale-while-revalidate=2",
    );
    expect(await unavailable.json()).toEqual({ kind: "unavailable" });

    const not_found = await live_state_response("yok", null);
    expect(not_found.status).toBe(200);
    expect(not_found.headers.get("Cache-Control")).toBe(
      "public, s-maxage=2, stale-while-revalidate=2",
    );
    expect(await not_found.json()).toEqual({ kind: "not_found" });
  });

  it("okuma hatasında 503 döner ve önbelleğe alınmaz", async () => {
    fake.set("get_selection_viewer", { data: null, error: { message: "boom" } });
    const res = await live_state_response(SELECTION_ID, null);
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe(LIVE_STATE_ERROR_CACHE_CONTROL);
  });
});
