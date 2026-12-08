import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductCard, type ProductCardData } from "./ProductCard";

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
const product: ProductCardData = {
  name: "Örnek Ürün",
  summary: "Ürünü tek cümlede anlatan sentetik bir özet metni.",
  category: "Web",
  maturity: "beta",
};

describe("ProductCard (shared)", () => {
  it("ad, özet, kategori ve olgunluk rozetini gösterir; bağlantı içermez", () => {
    render(<ProductCard product={product} />);

    expect(screen.getByRole("heading", { name: "Örnek Ürün" })).toBeInTheDocument();
    expect(screen.getByText(product.summary)).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("olgunluk seçilmemişse rozet göstermez", () => {
    render(<ProductCard product={{ ...product, maturity: null }} />);
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
  });
});
