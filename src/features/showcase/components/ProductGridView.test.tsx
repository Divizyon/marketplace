import { render, screen } from "@testing-library/react";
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
});
