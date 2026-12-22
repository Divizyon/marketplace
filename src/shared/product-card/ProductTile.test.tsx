import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductTile, type ProductTileData } from "./ProductTile";

const PRODUCT: ProductTileData = {
  slug: "kara-masal",
  name: "Kara Masal",
  summary: "İki kişilik dövüş oyunu.",
  category: "Oyun",
  maturity: null,
};

describe("ProductTile (T-180)", () => {
  it("olgunluk yoksa kategori ikinci kez yazılmaz", () => {
    render(<ProductTile product={PRODUCT} />);
    expect(screen.getAllByText("Oyun")).toHaveLength(1);
    expect(screen.getByText("İki kişilik dövüş oyunu.")).toBeVisible();
  });

  it("olgunluk varsa alt satırda rozet olarak durur, kategori yine bir kez yazılır", () => {
    render(<ProductTile product={{ ...PRODUCT, maturity: "beta" }} />);
    expect(screen.getByText("Beta")).toBeVisible();
    expect(screen.getAllByText("Oyun")).toHaveLength(1);
  });

  it("ikon yalnız ürünün logosu varsa çizilir; kapak ikon olarak yinelenmez", () => {
    const srcs = () => [...document.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    const cover = "https://ornek.test/kapak.jpg";
    const { rerender } = render(<ProductTile product={PRODUCT} coverUrl={cover} iconUrl={null} />);
    expect(srcs()).toEqual([cover]);
    // Vitrinin ikon haritası logosuz üründe kapağı verir.
    rerender(<ProductTile product={PRODUCT} coverUrl={cover} iconUrl={cover} />);
    expect(srcs()).toEqual([cover]);
    rerender(
      <ProductTile product={PRODUCT} coverUrl={cover} iconUrl="https://ornek.test/logo.png" />,
    );
    expect(srcs()).toEqual([cover, "https://ornek.test/logo.png"]);
  });
});
