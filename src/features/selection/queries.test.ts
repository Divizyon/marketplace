// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: vi.fn() }));

import { get_selection_viewer } from "./queries";
import { synthetic } from "./synthetic";

const PUBLISHED = "5e1ec710-0000-4000-8000-000000000001";
const P1 = "9a0d0c70-0000-4000-8000-000000000001";

describe("get_selection_viewer sözleşmesi (AC-4.3.2-05)", () => {
  it("seçki yoksa satır dönmez", async () => {
    expect(await get_selection_viewer("5e1ec710-0000-4000-8000-000000000099")).toEqual({
      ok: true,
      data: null,
    });
    expect(await get_selection_viewer("biçimsiz")).toEqual({ ok: true, data: null });
  });

  it.each([
    ["taslak", "5e1ec710-0000-4000-8000-000000000002"],
    ["kapalı", "5e1ec710-0000-4000-8000-000000000003"],
    ["arşivdeki", "5e1ec710-0000-4000-8000-000000000004"],
  ])("%s seçkide availability closed, diğer alanlar boş", async (_, id) => {
    expect(await get_selection_viewer(id)).toEqual({
      ok: true,
      data: {
        availability: "closed",
        title: null,
        event_date: null,
        phase: null,
        current_product: null,
        products: null,
        remaining_count: null,
        version: null,
      },
    });
  });

  it("yayındaki seçkide tüm alanlar döner, not dönmez", async () => {
    synthetic.save_presentation({
      ...synthetic.presentation(PUBLISHED),
      phase: "live",
      current_product_id: P1,
      presented_product_ids: [P1],
      is_rehearsal: false,
    });
    const result = await get_selection_viewer(PUBLISHED);
    expect(result).toMatchObject({
      ok: true,
      data: {
        availability: "available",
        title: "Demo Day · Aralık",
        event_date: "2026-12-14",
        phase: "live",
        current_product: { product_id: P1, short_code: "HK2M3N4P" },
        products: [{ product_id: P1 }],
        remaining_count: 4,
        version: expect.any(String),
      },
    });
    expect(JSON.stringify(result)).not.toContain("note");
  });
});
