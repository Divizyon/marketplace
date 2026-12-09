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

  it("kapak ve platform verilmezse ikisini de çizmez (mevcut çağrılar aynı kalır)", () => {
    const { container } = render(<ProductCard product={product} />);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByTestId("cover-placeholder")).not.toBeInTheDocument();
    expect(screen.queryByText(/Platform/)).not.toBeInTheDocument();
  });

  it("kapak URL'si varsa 16:9 süs görseli olarak gösterir (AC-3.3.1-02)", () => {
    const { container } = render(
      <ProductCard product={{ ...product, coverUrl: "https://ornek.test/kapak.webp" }} />,
    );

    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "https://ornek.test/kapak.webp");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveStyle({ aspectRatio: "16 / 9" });
    expect(screen.queryByTestId("cover-placeholder")).not.toBeInTheDocument();
  });

  it("kapak yoksa ya da imzalanamadıysa nötr yer tutucu gösterir", () => {
    const { container } = render(<ProductCard product={{ ...product, coverUrl: null }} />);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByTestId("cover-placeholder")).toHaveAttribute("aria-hidden", "true");
  });

  it("platformu ekran okuyucu ve üzerine gelme açıklamasıyla metin olarak gösterir", () => {
    render(<ProductCard product={{ ...product, platform: { code: "web", label: "Web" } }} />);

    const label = screen.getByTitle("Platform: Web");
    expect(label).toHaveTextContent("Platform: Web");
  });

  it("platform null ise gösterilmez", () => {
    render(<ProductCard product={{ ...product, platform: null }} />);
    expect(screen.queryByTitle(/Platform/)).not.toBeInTheDocument();
  });
});
