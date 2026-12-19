import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CountedCollection, DiscoveryProduct } from "../discovery-queries";
import theme from "./CollectionTheme.module.css";
import { DiscoveryList } from "./DiscoveryList";
import { HomeCollections } from "./HomeCollections";
import { ProductCollectionTags, RelatedCollectionProducts } from "./ProductCollections";

const list_product_collections = vi.fn();
const load_related_products = vi.fn();
vi.mock("../discovery-queries", () => ({
  list_product_collections: (id: string) => list_product_collections(id),
  load_related_products: (id: string) => load_related_products(id),
}));

const collection: CountedCollection = {
  id: "c1",
  slug: "iklim-1a2b3c4d",
  title: "iklim ürünleri",
  description: "Sentetik kısa açıklama.",
  color_theme: null,
  cover_path: null,
  cover_url: null,
  product_count: 5,
};
const product: DiscoveryProduct = {
  id: "p1",
  slug: "ornek-urun",
  name: "Örnek Ürün",
  summary: "Sentetik özet.",
  category: "web",
  maturity: "beta",
  coverUrl: null,
};

beforeEach(() => vi.clearAllMocks());

describe("HomeCollections", () => {
  it("öne çıkanı başlık, açıklama ve ürünleriyle gösterir (AC-8.2.2-01)", async () => {
    const data = { featured: { ...collection, products: [product] }, areas: [], strip: [] };
    render(await HomeCollections({ data: Promise.resolve(data) }));

    const area = screen.getByRole("region", { name: "iklim ürünleri" });
    expect(within(area).getByText("Öne çıkan koleksiyon")).toBeVisible();
    expect(within(area).getByText("Sentetik kısa açıklama.")).toBeVisible();
    expect(within(area).getByRole("link", { name: /Koleksiyonu incele$/ })).toHaveAttribute(
      "href",
      "/collections/iklim-1a2b3c4d",
    );
    expect(within(area).getByRole("link", { name: "Örnek Ürün ürününü incele" })).toHaveAttribute(
      "href",
      "/showcase/ornek-urun",
    );
  });

  it("seçilen renk teması karta ve öne çıkan alana uygulanır; seçilmediyse uygulanmaz", async () => {
    const dark = { ...collection, color_theme: "dark" as const };
    const data = {
      featured: { ...dark, products: [] },
      areas: [],
      strip: [dark, { ...collection, id: "c2" }],
    };
    const { container } = render(await HomeCollections({ data: Promise.resolve(data) }));
    const cards = screen.getAllByRole("link", { name: /^iklim ürünleri/ });
    expect(cards.map((card) => card.classList.contains(theme.dark))).toEqual([true, false]);
    expect(container.querySelectorAll(`.${theme.dark}`)).toHaveLength(2);
  });

  it("alanı seçilmiş koleksiyon varsa sağ kartta öne çıkan yerine alanlar döner (T-137)", async () => {
    const data = {
      featured: { ...collection, products: [product] },
      areas: [
        { ...collection, id: "a1", title: "Kod atölyesi", area: "yazilim" as const, products: [] },
      ],
      strip: [],
    };
    render(await HomeCollections({ data: Promise.resolve(data) }));

    const side = screen.getByRole("region", { name: "Alanların koleksiyonları" });
    expect(within(side).getByText("Yazılım")).toBeVisible();
    expect(within(side).getByRole("heading", { name: "Kod atölyesi" })).toBeVisible();
    expect(screen.queryByText("Öne çıkan koleksiyon")).toBeNull();
  });

  it("öne çıkan ve koleksiyon yoksa hiçbir alan çizmez (AC-8.2.2-01)", async () => {
    const data = Promise.resolve({ featured: null, areas: [], strip: [] });
    const { container } = render(await HomeCollections({ data }));
    expect(container).toBeEmptyDOMElement();
  });

  it("şeritte başlık, ürün sayısı ve Tümünü gör bağlantısı vardır (AC-8.2.2-02)", async () => {
    const data = Promise.resolve({ featured: null, areas: [], strip: [collection] });
    render(await HomeCollections({ data }));

    const strip = screen.getByRole("region", { name: "Koleksiyonlar" });
    expect(within(strip).getByRole("link", { name: /^Tümünü gör/ })).toHaveAttribute(
      "href",
      "/collections",
    );
    const card = within(strip).getByRole("link", { name: /iklim ürünleri/ });
    expect(card).toHaveTextContent("5 ürün");
    expect(card).toHaveTextContent("İ");
  });
});

describe("DiscoveryList", () => {
  it("koleksiyonları ve sayfa bağlantılarını gösterir", () => {
    render(<DiscoveryList items={[collection]} page={2} has_next />);
    expect(screen.getByRole("heading", { level: 2, name: "iklim ürünleri" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute("href", "/collections");
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/collections?page=3",
    );
  });

  it("sayı okunamadıysa kartta sayı yazmaz; tek sayfada gezinme çizmez", () => {
    render(
      <DiscoveryList items={[{ ...collection, product_count: null }]} page={1} has_next={false} />,
    );
    expect(screen.queryByText(/\d ürün/)).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("boş listeyi ve olmayan sayfayı ayrı anlatır", () => {
    const { rerender } = render(<DiscoveryList items={[]} page={1} has_next={false} />);
    expect(screen.getByText("Henüz yayında koleksiyon yok.")).toBeVisible();
    rerender(<DiscoveryList items={[]} page={9} has_next={false} />);
    expect(screen.getByRole("link", { name: "İlk sayfaya dön" })).toHaveAttribute(
      "href",
      "/collections",
    );
  });
});

describe("ürün detayı (AC-8.2.2-03)", () => {
  it("koleksiyonları etiket olarak bağlar", async () => {
    list_product_collections.mockResolvedValue([collection]);
    render(await ProductCollectionTags({ product_id: "p1" }));
    const tags = screen.getByRole("list", { name: "Koleksiyonlar" });
    expect(within(tags).getByRole("link", { name: "iklim ürünleri" })).toHaveAttribute(
      "href",
      "/collections/iklim-1a2b3c4d",
    );
  });

  it("aynı koleksiyondaki diğer ürünleri gösterir", async () => {
    load_related_products.mockResolvedValue({ collection, products: [product] });
    render(await RelatedCollectionProducts({ product_id: "p0" }));
    const area = screen.getByRole("region", { name: "Bu koleksiyondaki diğer ürünler" });
    expect(within(area).getByRole("link", { name: "iklim ürünleri" })).toBeVisible();
    expect(within(area).getByRole("link", { name: "Örnek Ürün ürününü incele" })).toBeVisible();
  });

  it("koleksiyon ya da öneri yoksa bölüm çizmez", async () => {
    list_product_collections.mockResolvedValue([]);
    load_related_products.mockResolvedValue(null);
    expect(await ProductCollectionTags({ product_id: "p1" })).toBeNull();
    expect(await RelatedCollectionProducts({ product_id: "p1" })).toBeNull();
  });
});
