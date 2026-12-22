import { act, fireEvent, render, screen, within } from "@testing-library/react";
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

vi.mock("./TopChartControls", () => ({ TopChartControls: () => null }));

const { TopChartView } = await import("./TopChartView");
const { ChartShelf } = await import("./ChartShelves");
type CatalogProduct = import("../catalog").CatalogProduct;

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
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
    publishedAt: "2026-12-01T09:00:00Z",
    updatedAt: "2026-12-18T09:00:00Z",
    teamSlug: null,
    collectionCount: 2,
    views30d: 40,
    likes: 0,
    editorsPickAt: null,
  };
}

const products = [product("Alfa"), product("Beta"), product("Gama")];
const covers = new Map<string, string | null>();

function shelf(chart: Parameters<typeof ChartShelf>[0]["chart"]) {
  render(<ChartShelf chart={chart} products={products} covers={covers} />);
  return screen.getByRole("region");
}

describe("TopChartView", () => {
  it.each([1, 3, 4, 5])("%i ürün için yalnızca podyumu ve kapak yedeklerini çizer", (count) => {
    const items = Array.from({ length: count }, (_, i) => product(`Deneme${i}`));
    render(
      <TopChartView
        chart="bakilan"
        catalog={{ products: items, categories: [], periods: [] }}
        covers={covers}
      />,
    );
    const podium = screen.getByRole("list");
    expect(podium).toHaveAccessibleName(`En çok ziyaret edilen ilk ${count} ürün`);
    expect(within(podium).getAllByRole("link")).toHaveLength(count);
    expect(within(podium).getAllByText("D")).toHaveLength(count);
  });

  it("bakılanlarda podyumun altında yalnızca 6–11. sıraları gösterir", () => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      ...product(`Test${i + 1}`),
      views30d: 20 - i,
    }));
    render(
      <TopChartView
        chart="bakilan"
        catalog={{ products: items, categories: [], periods: [] }}
        covers={covers}
      />,
    );

    const [, list] = screen.getAllByRole("list");
    const links = within(list).getAllByRole("link");
    expect(links).toHaveLength(6);
    links.forEach((link, i) => {
      expect(link).toHaveAccessibleName(`${i + 6}. Test${i + 6} ürününü incele`);
    });
  });

  it("bakılanlarda ilk beşi podyumda gösterir, altıncı sıradan itibaren göz ikonuyla görüntülenme gösterir", () => {
    const items = Array.from({ length: 7 }, (_, i) => ({
      ...product(`Test${i}`),
      views30d: 1233 + i,
      likes: 9,
    }));
    render(
      <TopChartView
        chart="bakilan"
        catalog={{ products: items, categories: [], periods: [] }}
        covers={covers}
      />,
    );

    const [podium, list] = screen.getAllByRole("list");
    expect(podium).toHaveAccessibleName("En çok ziyaret edilen ilk 5 ürün");
    expect(within(podium).getAllByRole("link")).toHaveLength(5);
    const first = within(podium).getByRole("link", { name: /1\. Test6.*1\.239 görüntülenme/ });
    expect(first).toHaveAttribute("href", "/showcase/test6");
    expect(within(first).getByText("Web")).toBeInTheDocument();
    expect(
      within(first).getByText("1.239 görüntülenme").querySelector("svg.lucide-eye"),
    ).toBeInTheDocument();
    expect(list).toHaveAttribute("start", "6");
    expect(within(list).getAllByRole("link")).toHaveLength(2);
    const sixth = screen.getByRole("link", { name: "6. Test1 ürününü incele" });
    expect(sixth).toHaveAttribute("href", "/showcase/test1");
    expect(within(sixth).getByText("Web")).toBeInTheDocument();
    expect(within(sixth).getByText("İncele")).toBeInTheDocument();
    const metric = within(sixth).getByText("1.234 görüntülenme");
    expect(metric.querySelector("svg.lucide-eye")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("1.233 görüntülenme")).toBeInTheDocument();
    expect(screen.queryByText(/9 beğeni/)).not.toBeInTheDocument();
  });
});

describe("ChartShelf", () => {
  it("başlık bağlantısı listeye gider", () => {
    const region = shelf("yeni");
    expect(within(region).getByRole("link", { name: "Yeni çıkanlar" })).toHaveAttribute(
      "href",
      expect.stringContaining("/top"),
    );
  });

  it("Yeni çıkanlar büyük kartlarla özetini gösterir", () => {
    const region = shelf("yeni");
    expect(within(region).getByText("Alfa için sentetik özet.")).toBeInTheDocument();
    expect(within(region).getByRole("link", { name: "Alfa ürününü incele" })).toHaveAttribute(
      "href",
      "/showcase/alfa",
    );
  });

  it("En çok ziyaret edilenler numaralı sıra ve görüntülenme gösterir", () => {
    const region = shelf("bakilan");
    expect(
      within(region).getByRole("link", { name: "1. Alfa ürününü incele" }),
    ).toBeInTheDocument();
    expect(within(region).getAllByText("Son 30 günde 40 görüntülenme")).toHaveLength(3);
  });

  it("Son güncellenenler güncelleme tarihini gösterir", () => {
    const region = shelf("guncel");
    expect(within(region).getAllByText(/^Güncellendi /)).toHaveLength(3);
    expect(within(region).queryByText("Alfa için sentetik özet.")).not.toBeInTheDocument();
  });

  // T-159: yatay kayan her rafta (Yeni çıkanlar, Son güncellenenler) sağ kenar
  // soluklaşır, sona gelince kalkar; kartlar soluk halde de bağlantı olarak kalır.
  it.each(["yeni", "guncel"] as const)("%s rafı sağda kart varken soluklaşır", (chart) => {
    const region = shelf(chart);
    const strip = within(region).getAllByRole("list")[0];
    const set = (scrollLeft: number) => {
      Object.defineProperty(strip, "clientWidth", { configurable: true, value: 500 });
      Object.defineProperty(strip, "scrollWidth", { configurable: true, value: 900 });
      strip.scrollLeft = scrollLeft;
      fireEvent.scroll(strip);
    };

    set(0);
    expect(strip).toHaveAttribute("data-end", "false");
    expect(within(region).getAllByRole("link").length).toBeGreaterThan(3);

    set(400);
    expect(strip).toHaveAttribute("data-end", "true");
  });

  // T-159 kararı: En çok ziyaret edilenler yatay kaymayan dikey listedir, soluklaşma almaz.
  it("En çok ziyaret edilenler soluklaşmaz", () => {
    const region = shelf("bakilan");
    expect(within(region).getAllByRole("list")[0]).not.toHaveAttribute("data-end");
  });
});

it("bilgi kartında 0 görüntülenme yazılmaz: sayaç okunamamış olabilir (T-183)", () => {
  vi.useFakeTimers();
  vi.spyOn(Element.prototype, "matches").mockReturnValue(true);
  const { container } = render(
    <ChartShelf chart="yeni" products={[{ ...product("Alfa"), views30d: 0 }]} covers={covers} />,
  );
  fireEvent.pointerEnter(container.querySelector("[data-product-tile]")!, { pointerType: "mouse" });
  act(() => vi.advanceTimersByTime(1500));
  const peek = document.querySelector("[data-product-peek]");
  expect(peek).toHaveTextContent("Alfa");
  expect(peek).not.toHaveTextContent("görüntülendi");
  vi.useRealTimers();
  vi.restoreAllMocks();
});
