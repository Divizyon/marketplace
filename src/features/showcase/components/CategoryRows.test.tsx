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
const ranks = () =>
  [...document.querySelectorAll("[data-rank]")].map((node) => node.textContent?.trim());

describe("CategoryRows sıralaması", () => {
  it("ranked: görüntülenmeye göre azalan; eşitlikte gelen sıra korunur", () => {
    render(<CategoryRows products={PRODUCTS} views={VIEWS} categoryLabels={LABELS} ranked />);
    expect(order()).toEqual(["/showcase/b", "/showcase/c", "/showcase/a"]);
    expect(ranks()).toEqual(["1", "2", "3"]);
    expect(screen.getAllByRole("link")[0]).toHaveAccessibleName(/1\. sırada/);
  });

  it("ranked: numara her olgunluk grubunda 1'den başlar, ilk üç işaretlenir", () => {
    const demos = ["a", "b", "c", "d"].map((id) => product(id));
    render(
      <CategoryRows
        products={[...demos, product("e", "live")]}
        views={VIEWS}
        categoryLabels={LABELS}
        ranked
      />,
    );
    // Yayında olanlar önce çizilir.
    expect(ranks()).toEqual(["1", "1", "2", "3", "4"]);
    const top = [...document.querySelectorAll("[data-rank]")].map((n) =>
      n.hasAttribute("data-top"),
    );
    expect(top).toEqual([true, true, true, true, false]);
  });

  it("görüntülenme okunamadıysa ya da ranked değilse sıra değişmez, numara yok", () => {
    const { unmount } = render(
      <CategoryRows products={PRODUCTS} views={null} categoryLabels={LABELS} ranked />,
    );
    expect(order()).toEqual(["/showcase/a", "/showcase/b", "/showcase/c"]);
    expect(ranks()).toEqual([]);
    unmount();

    render(<CategoryRows products={PRODUCTS} views={VIEWS} categoryLabels={LABELS} />);
    expect(order()).toEqual(["/showcase/a", "/showcase/b", "/showcase/c"]);
    expect(ranks()).toEqual([]);
    expect(screen.getAllByRole("link")[0]).not.toHaveAccessibleName(/sırada/);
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

  it("logo yoksa ikon kapaktan çizilir; kapak da yoksa baş harf görünür", () => {
    const { container, rerender } = render(
      <CategoryRows
        products={[product("a")]}
        covers={new Map([["a", "https://ornek.test/kapak.jpg"]])}
        categoryLabels={LABELS}
      />,
    );
    expect(container.querySelectorAll('img[src="https://ornek.test/kapak.jpg"]')).toHaveLength(2);

    rerender(<CategoryRows products={[product("a")]} covers={new Map()} categoryLabels={LABELS} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getAllByText("Ü").length).toBe(2);
  });
});
