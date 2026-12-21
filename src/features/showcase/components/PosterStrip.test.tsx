import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PosterStrip, type PosterProduct } from "./PosterStrip";

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
const products: PosterProduct[] = [1, 2, 3].map((n) => ({
  id: `00000000-0000-0000-0000-00000000000${n}`,
  slug: `ornek-urun-${n}`,
  name: `Örnek Ürün ${n}`,
  summary: "Sentetik özet.",
  category: "Web",
  maturity: "beta",
  cover: null,
}));

// jsdom yerleşim hesaplamaz; kaydırma ölçülerini elle veririz.
function measure(
  strip: HTMLElement,
  { scrollLeft, clientWidth, scrollWidth }: Record<string, number>,
) {
  Object.defineProperty(strip, "clientWidth", { configurable: true, value: clientWidth });
  Object.defineProperty(strip, "scrollWidth", { configurable: true, value: scrollWidth });
  strip.scrollLeft = scrollLeft;
  fireEvent.scroll(strip);
}

describe("PosterStrip raf sonu soluklaşması", () => {
  it("rafın başında (sağda kart var) soluklaşma açıktır", () => {
    render(<PosterStrip products={products} />);
    const strip = screen.getByRole("list");

    measure(strip, { scrollLeft: 0, clientWidth: 500, scrollWidth: 900 });

    expect(strip).toHaveAttribute("data-end", "false");
  });

  it("rafın sonuna gelince soluklaşma kalkar", () => {
    render(<PosterStrip products={products} />);
    const strip = screen.getByRole("list");

    measure(strip, { scrollLeft: 400, clientWidth: 500, scrollWidth: 900 });

    expect(strip).toHaveAttribute("data-end", "true");
  });

  it("taşma yoksa (tüm kartlar sığıyor) soluklaşma yoktur", () => {
    render(<PosterStrip products={products} />);
    const strip = screen.getByRole("list");

    measure(strip, { scrollLeft: 0, clientWidth: 900, scrollWidth: 900 });

    expect(strip).toHaveAttribute("data-end", "true");
  });

  // QA'daki 1921/1922: scrollLeft kesirli, boyutlar yuvarlanmış; kalan fark 1 px'ten büyük (1,6) ama son kart görünür.
  it("kesirli scrollLeft ile 1 px'ten büyük yuvarlama farkı kalsa da soluklaşma kalkar", () => {
    render(<PosterStrip products={products} />);
    const strip = screen.getByRole("list");

    measure(strip, { scrollLeft: 1420.4, clientWidth: 500, scrollWidth: 1922 });

    expect(strip).toHaveAttribute("data-end", "true");
  });

  it("eşik tam 3 px: 3 px kala soluklaşma kalkar, 4 px kala sürer", () => {
    render(<PosterStrip products={products} />);
    const strip = screen.getByRole("list");

    measure(strip, { scrollLeft: 1419, clientWidth: 500, scrollWidth: 1922 });
    expect(strip).toHaveAttribute("data-end", "true");

    measure(strip, { scrollLeft: 1418, clientWidth: 500, scrollWidth: 1922 });
    expect(strip).toHaveAttribute("data-end", "false");
  });

  it("geri kaydırınca soluklaşma geri gelir", () => {
    render(<PosterStrip products={products} />);
    const strip = screen.getByRole("list");

    measure(strip, { scrollLeft: 400, clientWidth: 500, scrollWidth: 900 });
    measure(strip, { scrollLeft: 100, clientWidth: 500, scrollWidth: 900 });

    expect(strip).toHaveAttribute("data-end", "false");
  });

  it("ürün sayısı değişince raf yeniden ölçülür", () => {
    const { rerender } = render(<PosterStrip products={products.slice(0, 1)} />);
    const strip = screen.getByRole("list");
    expect(strip).toHaveAttribute("data-end", "true");

    Object.defineProperty(strip, "clientWidth", { configurable: true, value: 500 });
    Object.defineProperty(strip, "scrollWidth", { configurable: true, value: 900 });
    rerender(<PosterStrip products={products} />);

    expect(strip).toHaveAttribute("data-end", "false");
  });

  it("kartlar soluk halde de tıklanabilir bağlantı olarak kalır", () => {
    render(<PosterStrip products={products} />);
    measure(screen.getByRole("list"), { scrollLeft: 0, clientWidth: 500, scrollWidth: 900 });

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(3);
    expect(links[2]).toHaveAttribute("href", "/showcase/ornek-urun-3");
  });
});
