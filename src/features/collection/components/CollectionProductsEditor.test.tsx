import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  add_collection_product: vi.fn(),
  move_collection_product: vi.fn(),
  remove_collection_product: vi.fn(),
}));
vi.mock("../actions", () => actions);
vi.mock("../save_note", () => ({ save_note: vi.fn() }));

import type { CollectionProduct } from "../types";
import { CollectionProductsEditor, PRODUCT_ORDER_SAVED } from "./CollectionProductsEditor";

const product = (id: string, name: string): CollectionProduct => ({
  id,
  name,
  team_name: null,
  maturity: null,
  cover_url: null,
  archived: false,
  curator_note: null,
});
const [A, B] = [product("p1", "Alfa"), product("p2", "Beta")];

function show() {
  render(
    <CollectionProductsEditor
      collection_id="k"
      initial_contents={{ items: [A, B], hidden_count: 0 }}
      candidates={[]}
    />,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("CollectionProductsEditor · sıralama (AC-8.1.1-02)", () => {
  it("sıra kaydedilince bildirir; sonraki işlemde bildirim kalkar", async () => {
    actions.move_collection_product.mockResolvedValue({
      ok: true,
      contents: { items: [B, A], hidden_count: 0 },
    });
    show();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Alfa ürününü aşağı taşı" })),
    );
    expect(actions.move_collection_product).toHaveBeenCalledWith("k", "p1", null);
    expect(screen.getByText(PRODUCT_ORDER_SAVED)).toBeInTheDocument();

    actions.remove_collection_product.mockResolvedValue({
      ok: true,
      contents: { items: [A], hidden_count: 0 },
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Beta ürününü koleksiyondan çıkar" })),
    );
    expect(screen.queryByText(PRODUCT_ORDER_SAVED)).not.toBeInTheDocument();
  });

  it("kaydedilemezse bildirim yerine hata gösterir", async () => {
    actions.move_collection_product.mockResolvedValue({ ok: false, error: "Olmadı." });
    show();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Alfa ürününü aşağı taşı" })),
    );
    expect(screen.getByText("Olmadı.")).toBeInTheDocument();
    expect(screen.queryByText(PRODUCT_ORDER_SAVED)).not.toBeInTheDocument();
  });
});
