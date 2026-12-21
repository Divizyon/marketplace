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

  it("kapak URL'si varsa süs görseli olarak gösterir (AC-3.3.1-02)", () => {
    const { container } = render(
      <ProductCard product={{ ...product, coverUrl: "https://ornek.test/kapak.webp" }} />,
    );

    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "https://ornek.test/kapak.webp");
    expect(img).toHaveAttribute("alt", "");
    expect(screen.queryByTestId("cover-placeholder")).not.toBeInTheDocument();
  });

  it("logo verilirse ikon logodan, verilmezse kapaktan çizilir (T-156)", () => {
    const cover = "https://ornek.test/kapak.webp";
    const logo = "https://ornek.test/logo.webp";
    const { container, rerender } = render(
      <ProductCard product={{ ...product, coverUrl: cover, iconUrl: logo }} />,
    );
    expect(container.querySelector("img")).toHaveAttribute("src", logo);
    rerender(<ProductCard product={{ ...product, coverUrl: cover, iconUrl: null }} />);
    expect(container.querySelector("img")).toHaveAttribute("src", cover);
  });

  it("kapak yoksa ya da imzalanamadıysa nötr yer tutucu gösterir", () => {
    const { container } = render(<ProductCard product={{ ...product, coverUrl: null }} />);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByTestId("cover-placeholder")).toHaveAttribute("aria-hidden", "true");
  });

  it("platformu ekran okuyucu ve üzerine gelme açıklamasıyla metin olarak gösterir", () => {
    render(
      <ProductCard
        product={{ ...product, category: "Araçlar", platform: { code: "web", label: "Web" } }}
      />,
    );

    const label = screen.getByTitle("Platform: Web");
    expect(label).toHaveTextContent("Platform: Web");
  });

  it("platform kategoriyle aynıysa tekrar yazılmaz", () => {
    render(<ProductCard product={{ ...product, platform: { code: "web", label: "Web" } }} />);
    expect(screen.queryByTitle(/Platform/)).not.toBeInTheDocument();
  });

  it("platform null ise gösterilmez", () => {
    render(<ProductCard product={{ ...product, platform: null }} />);
    expect(screen.queryByTitle(/Platform/)).not.toBeInTheDocument();
  });

  it("dönem verilmezse dönem etiketi çizmez (AC-6.3.3-02)", () => {
    render(<ProductCard product={product} period={null} />);
    expect(screen.queryByText("2026 Güz")).not.toBeInTheDocument();
  });

  it("dönem adresi verilirse etiket o dönemle filtreleyen bağlantıdır (AC-6.3.3-01/02)", () => {
    render(<ProductCard product={product} period={{ name: "2026 Güz", href: "/?period=d1" }} />);

    expect(
      screen.getByRole("link", { name: "2026 Güz dönemindeki ürünleri listele" }),
    ).toHaveAttribute("href", "/?period=d1");
  });

  it("adres verilmezse dönem etiketi düz rozet olarak görünür", () => {
    render(<ProductCard product={{ ...product, maturity: null }} period={{ name: "2026 Güz" }} />);

    expect(screen.getByText("2026 Güz")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("kategori ve olgunluk yoksa da dönem rozeti çizilir", () => {
    render(
      <ProductCard
        product={{ ...product, category: "", maturity: null }}
        period={{ name: "2026 Güz" }}
      />,
    );
    expect(screen.getByText("2026 Güz")).toBeInTheDocument();
  });

  it("mobilde görünür kalan rozet yalnızca dönem rozetidir (data-card-period, AC-6.3.3-01)", () => {
    const { container } = render(
      <ProductCard product={product} period={{ name: "2026 Güz", href: "/?period=d1" }} />,
    );

    const marked = container.querySelectorAll("[data-card-period]");
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent("2026 Güz");
    expect(marked[0]).toHaveAttribute("title", "2026 Güz");
    expect(screen.getByText("Beta")).not.toHaveAttribute("data-card-period");
  });

  it("dönemsiz kartta data-card-period işareti yoktur", () => {
    const { container } = render(<ProductCard product={product} />);
    expect(container.querySelector("[data-card-period]")).toBeNull();
  });

  it("beğeni sayısını meta satırının sonunda, ekran okuyucuya 'N beğeni' olarak gösterir (T-152)", () => {
    const { container } = render(<ProductCard product={product} likes={12} />);
    const likes = container.querySelector("[data-card-likes]");
    expect(likes).not.toBeNull();
    expect(likes?.parentElement?.lastElementChild).toBe(likes);
    expect(screen.getByText("12 beğeni")).toHaveClass("visually_hidden");
  });

  it("beğeni 0 ya da verilmezse sayı çizilmez (T-152)", () => {
    const { container, rerender } = render(<ProductCard product={product} likes={0} />);
    expect(container.querySelector("[data-card-likes]")).toBeNull();
    rerender(<ProductCard product={product} />);
    expect(container.querySelector("[data-card-likes]")).toBeNull();
  });
});
