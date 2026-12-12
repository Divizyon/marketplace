import { describe, expect, it } from "vitest";
import {
  addProduct,
  isProductAdded,
  moveProduct,
  removeProduct,
  setProductNote,
  toOrderedProductIds,
} from "./ordering";
import type { SelectionCandidate, SelectionProductItem } from "./types";

function candidate(id: string, name = `Ürün ${id}`): SelectionCandidate {
  return { id, name, team_name: "Squad 03", maturity: "beta", cover_url: null };
}

function itemsOf(...ids: string[]): SelectionProductItem[] {
  return ids.map((id, index) => ({ product: candidate(id), position: index + 1, note: null }));
}

const order = (items: readonly SelectionProductItem[]) =>
  items.map((item) => `${item.position}:${item.product.id}`);

describe("addProduct (AC-4.1.2-03 · TS-F4.1-011)", () => {
  it("eklenen ürünü listenin sonuna, sıradaki numarayla yerleştirir", () => {
    const next = addProduct(itemsOf("a", "b"), candidate("c"));
    expect(order(next)).toEqual(["1:a", "2:b", "3:c"]);
    expect(next[2].note).toBeNull();
  });

  it("aynı ürünü ikinci kez eklemez", () => {
    const items = itemsOf("a", "b");
    const next = addProduct(items, candidate("a"));
    expect(order(next)).toEqual(["1:a", "2:b"]);
    expect(isProductAdded(next, "a")).toBe(true);
    expect(isProductAdded(next, "z")).toBe(false);
  });
});

describe("moveProduct (AC-4.1.2-04 · TS-F4.1-012)", () => {
  it("ürünü yeni yerine taşır ve numaraları 1'den boşluksuz günceller", () => {
    expect(order(moveProduct(itemsOf("a", "b", "c"), 2, 0))).toEqual(["1:c", "2:a", "3:b"]);
    expect(order(moveProduct(itemsOf("a", "b", "c"), 0, 1))).toEqual(["1:b", "2:a", "3:c"]);
  });

  it("geçersiz dizinde ya da aynı yerde sırayı değiştirmez", () => {
    const items = itemsOf("a", "b");
    expect(order(moveProduct(items, 0, 0))).toEqual(["1:a", "2:b"]);
    expect(order(moveProduct(items, -1, 0))).toEqual(["1:a", "2:b"]);
    expect(order(moveProduct(items, 0, 2))).toEqual(["1:a", "2:b"]);
  });

  it("taşınan ürünün notunu korur ve sıralama için kimlikleri sırayla verir", () => {
    const items = setProductNote(itemsOf("a", "b"), "a", "Açılış konuşmasında göster.");
    const moved = moveProduct(items, 0, 1);
    expect(moved[1]).toMatchObject({ position: 2, note: "Açılış konuşmasında göster." });
    expect(toOrderedProductIds(moved)).toEqual(["b", "a"]);
  });
});

describe("removeProduct ve setProductNote (AC-4.1.2-05 · TS-F4.1-014)", () => {
  it("ürünü notuyla birlikte çıkarır ve kalanları yeniden numaralar", () => {
    const items = setProductNote(itemsOf("a", "b", "c"), "b", "Sentetik not");
    const next = removeProduct(items, "b");
    expect(order(next)).toEqual(["1:a", "2:c"]);
    expect(next.some((item) => item.note)).toBe(false);
  });

  it("tekrar eklenen ürün eski notu taşımaz", () => {
    const items = setProductNote(itemsOf("a"), "a", "Sentetik not");
    const next = addProduct(removeProduct(items, "a"), candidate("a"));
    expect(next[0].note).toBeNull();
  });

  it("null notu siler", () => {
    const items = setProductNote(itemsOf("a"), "a", "Sentetik not");
    expect(setProductNote(items, "a", null)[0].note).toBeNull();
  });
});
