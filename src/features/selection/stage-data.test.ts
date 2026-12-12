// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";
import {
  CODE_ROWS,
  HIDDEN,
  P1,
  PRODUCT_ROWS,
  PUBLIC_PRODUCT_ROWS,
  SELECTION_ID,
  presentation_row,
  selection_row,
} from "./__fixtures__/selection";

const { db, requireProgramTeam } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));

import { get_presenter_data } from "./stage-data";

const fake = fake_db();

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
  fake.rows("get_selection", [selection_row()]);
  fake.rows("list_selection_products", PRODUCT_ROWS);
  fake.rows("selection_products", CODE_ROWS);
  fake.rows("public_products", PUBLIC_PRODUCT_ROWS);
  fake.rows("selection_presentations", [presentation_row()]);
});

describe("get_presenter_data (US-4.2.4)", () => {
  it("yetkisizse okumaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("yetki"));
    await expect(get_presenter_data(SELECTION_ID)).rejects.toThrow();
    expect(fake.calls).toHaveLength(0);
  });

  it("notlar list_selection_products'tan gelir; sunuma alınmayanlar ayrı listelenir", async () => {
    const result = await get_presenter_data(SELECTION_ID);
    if (!result.ok || !result.data) throw new Error("veri bekleniyordu");
    expect(result.data.deck).toHaveLength(3);
    expect(result.data.deck[0]).toEqual({
      product_id: P1,
      name: "Örnek ürün 1",
      note: "Canlı demo için telefonu hazır tut.",
    });
    expect(result.data.deck.map((p) => p.product_id)).not.toContain(HIDDEN);
    expect(result.data.excluded).toEqual(["Örnek ürün 4"]);
    expect(result.data.presentation.started_at).toBe(presentation_row().started_at);
  });

  it("biçimsiz kimlikte ve olmayan seçkide null", async () => {
    expect(await get_presenter_data("yok")).toEqual({ ok: true, data: null });
    fake.rows("get_selection", []);
    expect(await get_presenter_data(SELECTION_ID)).toEqual({ ok: true, data: null });
  });
});
