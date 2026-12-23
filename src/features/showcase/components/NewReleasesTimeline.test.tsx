import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CatalogProduct } from "../catalog";
import { NewReleasesTimeline } from "./NewReleasesTimeline";

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
function product(name: string, publishedAt: string | null): CatalogProduct {
  return {
    id: name,
    slug: name.toLowerCase(),
    name,
    summary: `${name} için sentetik özet.`,
    category: "Web",
    categoryCode: "web",
    periodId: null,
    maturity: "beta",
    publishedAt,
    updatedAt: null,
    teamSlug: null,
    collectionCount: 0,
    views30d: 0,
    likes: 0,
    comments: 0,
    editorsPickAt: null,
  };
}

const products = [
  product("Alfa", "2027-01-03T09:00:00Z"),
  product("Beta", "2026-12-01T09:00:00Z"),
  // 1 Aralık 00:30 İstanbul (UTC'de 30 Kasım): Beta ile aynı ayda, ondan eski.
  product("Gama", "2026-11-30T21:30:00Z"),
  product("Delta", null),
];

function renderTimeline(covers = new Map<string, string | null>()) {
  render(<NewReleasesTimeline products={products} covers={covers} />);
  // Ay grupları: her h2 ay başlığının bulunduğu liste öğesi.
  return screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.closest("li") as HTMLElement);
}

describe("NewReleasesTimeline", () => {
  it("ürünleri İstanbul saatine göre ay ay gruplar: en yeni ay üstte, ay başlığı h2, altında yıl", () => {
    const groups = renderTimeline();
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(["Ocak ayında çıkanlar", "Aralık ayında çıkanlar"]);
    expect(within(groups[0]).getByText("2027")).toBeInTheDocument();
    expect(within(groups[1]).getByText("2026")).toBeInTheDocument();
    expect(
      within(groups[1])
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(["/showcase/beta", "/showcase/gama"]);
  });

  it("yalnız en üstteki ay vurgulanır", () => {
    const groups = renderTimeline();
    expect(groups[0]).toHaveAttribute("data-current");
    expect(groups[1]).not.toHaveAttribute("data-current");
  });

  it("kart ürün sayfasına gider, ad ve kategori gösterir; özet ve Tümünü gör yok", () => {
    const groups = renderTimeline();
    const card = within(groups[0]).getByRole("link", { name: /Alfa/ });
    expect(card).toHaveAttribute("href", "/showcase/alfa");
    expect(within(card).getByText("Web")).toBeInTheDocument();
    expect(screen.queryByText("Alfa için sentetik özet.")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Tümünü gör/ })).not.toBeInTheDocument();
  });

  it("tarihsiz ürün gösterilmez", () => {
    renderTimeline();
    expect(screen.queryByText("Delta")).not.toBeInTheDocument();
  });

  it("kapak yoksa baş harfli yedek ikon çizilir", () => {
    renderTimeline(new Map([["Alfa", "https://example.test/alfa.webp"]]));
    expect(screen.getAllByTestId("cover-placeholder")).toHaveLength(2);
  });
});
