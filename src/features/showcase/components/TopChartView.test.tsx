import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("../queries", () => ({ listPublicCoverUrls: vi.fn() }));
vi.mock("@/shared/units/server", () => ({
  listUnitCategories: vi.fn(),
  unitCategoryCodes: vi.fn(),
  readUnit: vi.fn(),
}));
vi.mock("../likes", () => ({ listLikeCounts: vi.fn() }));
// Liste ve kategori seçimi istemci bileşenidir (yönlendirici ister); burada konu değil.
vi.mock("./TopChartControls", () => ({ TopChartControls: () => null }));

const { TopChartView, CHART_LEADS } = await import("./TopChartView");
type CatalogProduct = import("../catalog").CatalogProduct;
type Catalog = import("../catalog").Catalog;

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
    updatedAt: "2026-12-18T09:00:00Z",
    teamSlug: null,
    collectionCount: 0,
    views30d: 0,
    likes: 0,
    editorsPickAt: null,
  };
}

const catalog = (products: CatalogProduct[]): Catalog => ({
  products,
  categories: [{ value: "web", label: "Web", count: products.length, isActive: true }],
  periods: [],
});
const covers = new Map<string, string | null>();

describe("TopChartView", () => {
  it("Yeni çıkanlar numaralı sıra yerine aylara göre zaman çizelgesiyle çizilir", () => {
    render(
      <TopChartView
        catalog={catalog([
          product("Alfa", "2026-12-10T09:00:00Z"),
          product("Beta", "2026-11-10T09:00:00Z"),
        ])}
        chart="yeni"
        covers={covers}
      />,
    );
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(["Aralık ayında çıkanlar", "Kasım ayında çıkanlar"]);
    expect(screen.getByRole("link", { name: /Alfa/ })).toHaveAttribute("href", "/showcase/alfa");
    expect(screen.queryByRole("link", { name: "1. Alfa ürününü incele" })).not.toBeInTheDocument();
  });

  it("Yeni çıkanlarda tarihsiz ürün gösterilmez; tarihi dolu en yeni ürünler sınırı doldurur", () => {
    const dated = Array.from({ length: 22 }, (_, i) =>
      product(`Urun${i + 1}`, `2026-12-${String(i + 1).padStart(2, "0")}T09:00:00Z`),
    );
    render(
      <TopChartView
        catalog={catalog([product("Tarihsiz", null), ...dated])}
        chart="yeni"
        covers={covers}
      />,
    );
    expect(screen.queryByText("Tarihsiz")).not.toBeInTheDocument();
    // Sınır (20) aynı: en eski iki ürün dışarıda kalır.
    expect(screen.getAllByRole("link")).toHaveLength(20);
    expect(screen.getByText("Urun22")).toBeInTheDocument();
    expect(screen.queryByText("Urun2")).not.toBeInTheDocument();
  });

  it("Yeni çıkanlarda tarihli ürün yoksa boş durum gösterilir", () => {
    render(
      <TopChartView catalog={catalog([product("Tarihsiz", null)])} chart="yeni" covers={covers} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Bu listede henüz ürün yok");
  });

  it("diğer listeler numaralı sırada kalır", () => {
    render(
      <TopChartView
        catalog={catalog([product("Alfa", "2026-12-10T09:00:00Z")])}
        chart="guncel"
        covers={covers}
      />,
    );
    expect(screen.getByRole("link", { name: "1. Alfa ürününü incele" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("Yeni çıkanlar açıklaması aylara göre gruplamayı söyler", () => {
    expect(CHART_LEADS.yeni).toBe("En son yayımlanan ürünler, yayımlandıkları aya göre.");
  });
});
