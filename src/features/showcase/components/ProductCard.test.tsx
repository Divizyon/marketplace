import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ShowcaseProduct } from "../types";
import { ProductCard } from "./ProductCard";

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
const product: ShowcaseProduct = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "ornek-urun",
  name: "Örnek Ürün",
  summary: "Ürünü tek cümlede anlatan sentetik bir özet metni.",
  category: "Web",
  maturity: "beta",
};

describe("ProductCard", () => {
  it("ad, özet, olgunluk rozetini ve detay linkini gösterir", () => {
    render(<ProductCard product={product} />);

    expect(screen.getByRole("heading", { name: "Örnek Ürün" })).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ürününü incele/ })).toHaveAttribute(
      "href",
      "/showcase/ornek-urun",
    );
  });

  it("kategori etiketi o kategoriyle filtreleyen bağlantıdır, olgunluk etiketi değildir", () => {
    render(<ProductCard product={{ ...product, category_code: "web" }} />);

    expect(screen.getByRole("link", { name: /Web kategorisindeki/ })).toHaveAttribute(
      "href",
      "/?category=web",
    );
    expect(screen.queryByRole("link", { name: /Beta/ })).not.toBeInTheDocument();
  });

  it("olgunluk seçilmemişse rozet göstermez", () => {
    render(<ProductCard product={{ ...product, maturity: null }} />);
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
  });

  it("dönem etiketi düz metindir, bağlantı değildir (21 Ara kararı)", () => {
    render(<ProductCard product={product} period={{ name: "2026 Güz" }} />);

    expect(screen.getByText("2026 Güz")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /dönemindeki/ })).not.toBeInTheDocument();
  });

  it("dönemsiz üründe dönem etiketi yoktur", () => {
    render(<ProductCard product={product} />);
    expect(screen.queryByRole("link", { name: /dönemindeki/ })).not.toBeInTheDocument();
  });
});
