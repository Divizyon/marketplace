import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogProduct } from "../catalog";

const { loadCatalog } = vi.hoisted(() => ({ loadCatalog: vi.fn() }));

vi.mock("../catalog", () => ({
  loadCatalog,
  chartCovers: async (products: CatalogProduct[]) => new Map(products.map((p) => [p.id, null])),
}));
vi.mock("../queries", () => ({ withLogoIcons: async (covers: unknown) => covers }));
// Ürün adları gerçek ürünlere bağlı kalmasın diye liste içeriği sentetiktir.
vi.mock("../app-lists", () => ({
  APP_LISTS: [
    { slug: "birinci", title: "Birinci liste", products: ["gama", "alfa"] },
    { slug: "ikinci", title: "İkinci liste", products: ["beta", "kalkmis-urun"] },
    { slug: "bos", title: "Boş liste", products: ["kalkmis-urun"] },
  ],
}));

const { AppListShelves } = await import("./AppListShelves");

function product(name: string): CatalogProduct {
  return {
    id: name,
    slug: name.toLowerCase(),
    name,
    summary: `${name} için sentetik özet.`,
    category: "Web",
    categoryCode: "web",
    periodId: null,
    maturity: "beta",
    publishedAt: null,
    updatedAt: null,
    teamSlug: null,
    collectionCount: 0,
    views30d: 0,
    likes: 0,
    comments: 0,
    editorsPickAt: null,
  };
}

function catalog(...names: string[]) {
  loadCatalog.mockResolvedValue({
    ok: true,
    data: { products: names.map(product), categories: [], periods: [] },
  });
}

const hrefs = (list: string) =>
  within(screen.getByRole("region", { name: list }))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

describe("AppListShelves", () => {
  beforeEach(() => loadCatalog.mockReset());

  it("her listeyi kendi başlığıyla, ürünleri listede yazıldığı sırayla çizer", async () => {
    catalog("Alfa", "Beta", "Gama");
    render(await AppListShelves());

    expect(hrefs("Birinci liste")).toEqual(["/showcase/gama", "/showcase/alfa"]);
  });

  it("vitrinden kalkan ürünü atlar, ürünü kalmayan listeyi çizmez", async () => {
    catalog("Alfa", "Beta", "Gama");
    render(await AppListShelves());

    expect(hrefs("İkinci liste")).toEqual(["/showcase/beta"]);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Birinci liste",
      "İkinci liste",
    ]);
  });

  it("hiçbir ürün vitrinde değilse bunu söyler", async () => {
    catalog("Başka");
    render(await AppListShelves());

    expect(screen.getByText("Listelerdeki ürünler şu an vitrinde değil.")).toBeVisible();
  });

  it("katalog okunamazsa hatayı gösterir", async () => {
    loadCatalog.mockResolvedValue({ ok: false, error: "Ürünler yüklenemedi." });
    render(await AppListShelves());

    expect(screen.getByText("Ürünler yüklenemedi.")).toBeVisible();
    expect(screen.queryByRole("region")).toBeNull();
  });
});
