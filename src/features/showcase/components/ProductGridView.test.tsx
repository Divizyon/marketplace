import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";
import type { ShowcasePage, ShowcaseProduct } from "../types";
import { ProductGridView } from "./ProductGridView";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const product: ShowcaseProduct = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "ornek-urun",
  name: "Örnek Ürün",
  summary: "Ürünü tanıtan sentetik bir özet.",
  category: "Web",
  maturity: "beta",
};

const page = (products: ShowcaseProduct[]): ShowcasePage => ({ products, hasNextPage: false });

describe("ProductGridView", () => {
  it("yükleme hatasını uyarı olarak ve yeniden deneme düğmesiyle gösterir", () => {
    render(<ProductGridView result={fail("Ürünler şu an yüklenemiyor.")} />);

    expect(screen.getByRole("alert")).toHaveTextContent(/^Ürünler şu an yüklenemiyor\.$/);
    expect(screen.getByRole("button", { name: "Yeniden Dene" })).toBeEnabled();
    expect(screen.queryByText("Henüz yayımlanmış ürün yok.")).not.toBeInTheDocument();
  });

  it("boş listeyi kendi mesajıyla gösterir", () => {
    render(<ProductGridView result={ok(page([]))} />);

    expect(screen.getByText("Henüz yayımlanmış ürün yok.")).toBeVisible();
    expect(screen.queryByText("Ürünler şu an yüklenemiyor.")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Yeniden Dene" })).not.toBeInTheDocument();
  });

  it("filtreyle eşleşen ürün yoksa ayrı bilgilendirme gösterir (AC-3.4.1-02)", () => {
    render(<ProductGridView result={ok(page([]))} filtered />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Seçilen filtrelerle eşleşen ürün bulunamadı.",
    );
    expect(screen.queryByText("Henüz yayımlanmış ürün yok.")).not.toBeInTheDocument();
  });

  it("aramayla eşleşen ürün yoksa mesaj ve sıfırlama bağlantısı gösterir (AC-3.4.2-02)", () => {
    render(<ProductGridView result={ok(page([]))} filtered searched resetHref="/?sort=name" />);

    expect(screen.getByRole("status")).toHaveTextContent("Aramanızla eşleşen ürün bulunamadı");
    expect(screen.getByRole("link", { name: "Aramayı ve Filtreleri Sıfırla" })).toHaveAttribute(
      "href",
      "/?sort=name",
    );
    expect(
      screen.queryByText("Seçilen filtrelerle eşleşen ürün bulunamadı."),
    ).not.toBeInTheDocument();
  });

  it("dolu listede ürün kartlarını gösterir", () => {
    const secondProduct: ShowcaseProduct = {
      ...product,
      id: "00000000-0000-0000-0000-000000000002",
      slug: "ikinci-urun",
      name: "İkinci Ürün",
    };
    render(<ProductGridView result={ok(page([product, secondProduct]))} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Örnek Ürün" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "İkinci Ürün" })).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("Henüz yayımlanmış ürün yok.")).not.toBeInTheDocument();
  });

  it("tek sayfalık listede sayfa gezinmesi çizmez", () => {
    render(<ProductGridView result={ok(page([product]))} />);

    expect(screen.queryByRole("navigation", { name: "Sayfalama" })).not.toBeInTheDocument();
  });

  it("listenin altında Önceki / Sonraki bağlantılarını gösterir (AC-3.3.1-01)", () => {
    render(
      <ProductGridView
        result={ok({ products: [product], hasNextPage: true })}
        pages={{
          page: 2,
          previousHref: "/?sort=name",
          nextHref: "/?sort=name&page=3",
          firstHref: "/?sort=name",
        }}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Sayfalama" });
    expect(within(nav).getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/?sort=name",
    );
    expect(within(nav).getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/?sort=name&page=3",
    );
  });

  it("sonuçların ötesindeki sayfada 404 yerine mesaj ve 1. sayfa bağlantısı gösterir", () => {
    render(
      <ProductGridView
        result={ok(page([]))}
        filtered
        pages={{ page: 99, previousHref: "/?page=98", nextHref: null, firstHref: "/" }}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Bu sayfada ürün yok.");
    expect(screen.getByRole("link", { name: "İlk sayfaya dön" })).toHaveAttribute("href", "/");
    expect(screen.queryByText("Henüz yayımlanmış ürün yok.")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Seçilen filtrelerle eşleşen ürün bulunamadı."),
    ).not.toBeInTheDocument();
  });

  it("kapak verilen kartta kapağı, kapağı olmayan kartta yer tutucuyu çizer (AC-3.3.1-02)", () => {
    const second: ShowcaseProduct = {
      ...product,
      id: "00000000-0000-0000-0000-000000000002",
      slug: "ikinci-urun",
      name: "İkinci Ürün",
    };
    const covers = new Map([[product.id, "https://example.test/kapak.webp"]]);
    const { container } = render(
      <ProductGridView
        result={ok(page([{ ...product, platforms: [{ code: "mobile", label: "Mobil" }] }, second]))}
        covers={covers}
      />,
    );

    const cards = screen.getAllByRole("listitem");
    expect(cards[0].querySelector("img")).toHaveAttribute("src", "https://example.test/kapak.webp");
    expect(within(cards[0]).getByText("Mobil")).toBeVisible();
    expect(within(cards[1]).queryByText("Mobil")).not.toBeInTheDocument();
    expect(within(cards[1]).getByTestId("cover-placeholder")).toBeInTheDocument();
    expect(container.querySelectorAll("img")).toHaveLength(1);
  });

  it("kapak haritası verilmezse kartlarda kapak alanı çizmez", () => {
    render(<ProductGridView result={ok(page([product]))} />);

    expect(screen.queryByTestId("cover-placeholder")).not.toBeInTheDocument();
    expect(screen.getByRole("listitem").querySelector("img")).toBeNull();
  });

  it("dönemi olan kartta dönem bağlantısını çizer, dönemsiz kartta çizmez (AC-6.3.3-01/02)", () => {
    const second: ShowcaseProduct = {
      ...product,
      id: "00000000-0000-0000-0000-000000000002",
      slug: "ikinci-urun",
      name: "İkinci Ürün",
    };
    const periods = new Map([[product.id, { name: "2026 Güz", href: "/?period=d1" }]]);
    render(<ProductGridView result={ok(page([product, second]))} periods={periods} />);

    const cards = screen.getAllByRole("listitem");
    expect(
      within(cards[0]).getByRole("link", { name: "2026 Güz dönemindeki ürünleri listele" }),
    ).toHaveAttribute("href", "/?period=d1");
    expect(within(cards[1]).queryByText("2026 Güz")).not.toBeInTheDocument();
  });
});
