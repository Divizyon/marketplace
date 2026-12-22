import { render, screen } from "@testing-library/react";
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

  it("limit bütün gruplara birlikte uygulanır; sıra kesmeden önce kurulur", () => {
    render(
      <CategoryRows
        products={[...PRODUCTS, product("e", "live")]}
        views={VIEWS}
        categoryLabels={LABELS}
        sortByViews
        limit={2}
      />,
    );
    expect(order()).toEqual(["/showcase/e", "/showcase/b"]);
  });

  it("offset sonraki sayfayı verir: gruplar kaldığı yerden sürer", () => {
    render(
      <CategoryRows
        products={[...PRODUCTS, product("e", "live")]}
        views={VIEWS}
        categoryLabels={LABELS}
        sortByViews
        offset={2}
        limit={2}
      />,
    );
    expect(order()).toEqual(["/showcase/c", "/showcase/a"]);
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
