// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: vi.fn() }));

import { LIVE_STATE_CACHE_CONTROL, live_state_response } from "./live-state";
import { synthetic } from "./synthetic";

const PUBLISHED = "5e1ec710-0000-4000-8000-000000000001";
const DRAFT = "5e1ec710-0000-4000-8000-000000000002";
const P1 = "9a0d0c70-0000-4000-8000-000000000001";

describe("live_state_response", () => {
  it("görünümü sürümle döner; aynı sürümde gövdesiz 304 döner", async () => {
    const first = await live_state_response(PUBLISHED, null);
    const etag = first.headers.get("ETag");
    expect(first.status).toBe(200);
    expect(first.headers.get("Cache-Control")).toBe(LIVE_STATE_CACHE_CONTROL);
    expect(await first.json()).toMatchObject({
      kind: "found",
      view: { phase: expect.any(String) },
    });

    const second = await live_state_response(PUBLISHED, etag);
    expect(second.status).toBe(304);
    expect(await second.text()).toBe("");
  });

  it("sahnede ürün değişince sürüm değişir ve yeni ürün gelir (AC-4.3.2-02)", async () => {
    const before = (await live_state_response(PUBLISHED, null)).headers.get("ETag");
    synthetic.save_presentation({
      ...synthetic.presentation(PUBLISHED),
      phase: "live",
      current_product_id: P1,
      presented_product_ids: [P1],
      is_rehearsal: false,
      updated_at: "2026-12-14T10:00:01.000Z",
    });
    const after = await live_state_response(PUBLISHED, before);
    expect(after.status).toBe(200);
    expect(await after.json()).toMatchObject({
      view: {
        phase: "live",
        current_product: { product_id: P1, href: "/s/HK2M3N4P?via=list" },
        products: [{ product_id: P1 }],
        remaining_count: 4,
      },
    });
  });

  it("Yayında olmayan seçki için erişime kapalı, olmayan için bulunamadı döner (AC-4.3.2-05)", async () => {
    expect(await (await live_state_response(DRAFT, null)).json()).toEqual({ kind: "unavailable" });
    expect(await (await live_state_response("yok", null)).json()).toEqual({ kind: "not_found" });
    expect(
      await (await live_state_response("5e1ec710-0000-4000-8000-000000000099", null)).json(),
    ).toEqual({
      kind: "not_found",
    });
  });
});
