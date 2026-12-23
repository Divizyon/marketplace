import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ShowcaseProduct } from "../types";
import { CategoryRows } from "./CategoryRows";

function product(id: string, maturity: ShowcaseProduct["maturity"] = "demo"): ShowcaseProduct {
  return { id, slug: id, name: `Ürün ${id}`, summary: "", category: "web", maturity };
}

const PRODUCTS = [product("a"), product("b"), product("c")];
const VIEWS = new Map([
  ["a", 1],
  ["b", 5],
  ["c", 5],
]);
const LABELS = new Map([["web", "Web"]]);

const order = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

describe("CategoryRows sıralaması", () => {
  it("sözlükte olmayan kategorinin kodu yerine Diğer gösterir", () => {
    render(<CategoryRows products={[product("a")]} categoryLabels={new Map()} />);
    expect(screen.getByRole("link")).toHaveAccessibleName(/^Ürün a, Diğer/);
    expect(screen.queryByText("web")).not.toBeInTheDocument();
  });

  it("sortByViews: görüntülenmeye göre azalan; eşitlikte gelen sıra korunur, numara yazılmaz", () => {
    render(<CategoryRows products={PRODUCTS} views={VIEWS} categoryLabels={LABELS} sortByViews />);
    expect(order()).toEqual(["/showcase/b", "/showcase/c", "/showcase/a"]);
    expect(screen.getAllByRole("link")[0]).toHaveAccessibleName(/^Ürün b, Web/);
    expect(document.querySelector("[data-rank], [data-top]")).toBeNull();
  });

  it("görüntülenme okunamadıysa ya da sortByViews değilse gelen sıra korunur", () => {
    const { unmount } = render(
      <CategoryRows products={PRODUCTS} views={null} categoryLabels={LABELS} sortByViews />,
    );
    expect(order()).toEqual(["/showcase/a", "/showcase/b", "/showcase/c"]);
    unmount();

    render(<CategoryRows products={PRODUCTS} views={VIEWS} categoryLabels={LABELS} />);
    expect(order()).toEqual(["/showcase/a", "/showcase/b", "/showcase/c"]);
  });

  it("paged: her grup kendi içinde sayfalıdır, sıralama bütün gruba uygulanır; tek sayfada ok yok", () => {
    const many = Array.from({ length: 13 }, (_, i) => product(`u${i}`));
    render(
      <CategoryRows
        products={[...many, product("e", "live")]}
        views={new Map([["u12", 9]])}
        categoryLabels={LABELS}
        sortByViews
        paged
      />,
    );
    expect(order()).toHaveLength(14);
    expect(order().slice(0, 2)).toEqual(["/showcase/e", "/showcase/u12"]);
    const pages = within(screen.getByRole("group", { name: "Demolar sayfaları" }));
    // Sayfada en çok 6 ürün: 13 ürün 3 sayfadır.
    expect(pages.getByText(/1 \/ 3/)).toBeVisible();
    expect(pages.getByRole("button", { name: "Önceki sayfa" })).toBeDisabled();
    expect(pages.getByRole("button", { name: "Sonraki sayfa" })).toBeEnabled();
    expect(screen.queryByRole("group", { name: "Yayında olanlar sayfaları" })).toBeNull();
  });
});

describe("CategoryRows kartı", () => {
  it("logosu olan üründe büyük görsel kapaktır, küçük ikon logodur", () => {
    const { container } = render(
      <CategoryRows
        products={[{ ...product("a"), summary: "Kısa özet" }]}
        covers={new Map([["a", "https://ornek.test/kapak.jpg"]])}
        icons={new Map([["a", "https://ornek.test/logo.png"]])}
        views={VIEWS}
        categoryLabels={LABELS}
      />,
    );
    expect([...container.querySelectorAll("img")].map((img) => img.getAttribute("src"))).toEqual([
      "https://ornek.test/kapak.jpg",
      "https://ornek.test/logo.png",
    ]);
    // AC-3.3.1: özet, kategori ve olgunluk rozeti kartta durur.
    expect(screen.getByText("Kısa özet")).toBeVisible();
    expect(screen.getByText("Web")).toBeVisible();
    expect(screen.getByText("Demo")).toBeVisible();
  });

  it("logo yoksa ikon çizilmez, kapak yinelenmez; kapak da yoksa baş harf bir kez görünür", () => {
    const { container, rerender } = render(
      <CategoryRows
        products={[product("a")]}
        covers={new Map([["a", "https://ornek.test/kapak.jpg"]])}
        icons={new Map([["a", "https://ornek.test/kapak.jpg"]])}
        categoryLabels={LABELS}
      />,
    );
    expect(container.querySelectorAll("img")).toHaveLength(1);

    rerender(<CategoryRows products={[product("a")]} covers={new Map()} categoryLabels={LABELS} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getAllByText("Ü")).toHaveLength(1);
  });
});
