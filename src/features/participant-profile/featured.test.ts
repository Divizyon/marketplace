import { describe, expect, it } from "vitest";
import { buildFeaturedProducts } from "./featured";

// Sentetik veri.
const PRODUCTS = [
  { id: "a", name: "Zeytin", status: "published" },
  { id: "b", name: "Çizim", status: "published" },
  { id: "c", name: "Arşivli", status: "archived" },
  { id: "d", name: "Gizli", status: "published" },
];

describe("buildFeaturedProducts (T-111 · AC-7.1.1-04)", () => {
  it("yalnız Yayında ve gizlenmemiş ürünler seçilebilir, Türkçe ad sırasıyla", () => {
    const data = buildFeaturedProducts(PRODUCTS, new Set(["d"]), []);
    expect(data.options).toEqual([
      { product_id: "b", name: "Çizim" },
      { product_id: "a", name: "Zeytin" },
    ]);
  });

  it("seçim sırası position'a göre; artık seçilemeyen ürün düşer", () => {
    const data = buildFeaturedProducts(PRODUCTS, new Set(["d"]), [
      { product_id: "d", position: 1 },
      { product_id: "a", position: 3 },
      { product_id: "c", position: 2 },
      { product_id: "b", position: 2 },
    ]);
    expect(data.selected).toEqual(["b", "a"]);
  });
});
