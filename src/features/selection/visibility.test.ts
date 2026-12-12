import { describe, expect, it } from "vitest";
import { visible_products } from "./visibility";
import type { PresentationState } from "./types";

const DECK = ["p1", "p2", "p3", "p4"].map((product_id, i) => ({ product_id, position: i + 1 }));

function state(patch: Partial<PresentationState>): PresentationState {
  return {
    selection_id: "s1",
    phase: "not_started",
    current_product_id: null,
    presented_product_ids: [],
    is_rehearsal: false,
    updated_at: "2026-12-14T10:00:00.000Z",
    ...patch,
  };
}

describe("visible_products (AC-4.3.2-02/03/04)", () => {
  it("sunum başlamadan ürün listelenmez, sahnede sunum yok", () => {
    expect(visible_products(DECK, state({}))).toEqual({
      phase: "not_started",
      current_id: null,
      listed_ids: [],
      remaining: 4,
    });
  });

  it("sunum sürerken sunulanlar ve sahnedeki ürün sunum sırasıyla listelenir", () => {
    const view = visible_products(
      DECK,
      state({ phase: "live", current_product_id: "p3", presented_product_ids: ["p3", "p1"] }),
    );
    expect(view).toEqual({
      phase: "live",
      current_id: "p3",
      listed_ids: ["p1", "p3"],
      remaining: 2,
    });
  });

  it("açılış ve kapanışta sahnede ürün yoktur ama liste korunur", () => {
    expect(visible_products(DECK, state({ phase: "opening" }))).toMatchObject({
      phase: "live",
      current_id: null,
      listed_ids: [],
    });
    expect(
      visible_products(DECK, state({ phase: "closing", presented_product_ids: ["p1", "p2"] })),
    ).toMatchObject({ current_id: null, listed_ids: ["p1", "p2"], remaining: 2 });
  });

  it("sunum bitince tüm ürünler listelenir", () => {
    expect(
      visible_products(DECK, state({ phase: "ended", presented_product_ids: ["p1"] })),
    ).toEqual({
      phase: "ended",
      current_id: null,
      listed_ids: ["p1", "p2", "p3", "p4"],
      remaining: 0,
    });
  });

  it("prova sunumu izleyiciye yansımaz", () => {
    const rehearsal = state({
      phase: "live",
      current_product_id: "p1",
      presented_product_ids: ["p1"],
      is_rehearsal: true,
    });
    expect(visible_products(DECK, rehearsal)).toMatchObject({
      phase: "not_started",
      current_id: null,
      listed_ids: [],
    });
  });

  it("sunumdan çıkmış ürün listelenmez ve sahnede gösterilmez", () => {
    const view = visible_products(
      DECK,
      state({ phase: "live", current_product_id: "gone", presented_product_ids: ["gone", "p1"] }),
    );
    expect(view).toMatchObject({ current_id: null, listed_ids: ["p1"], remaining: 3 });
  });
});
