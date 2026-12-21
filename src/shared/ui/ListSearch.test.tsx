import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ListSearch } from "./ListSearch";

describe("ListSearch", () => {
  it("GET formudur, q alanını mevcut değerle doldurur", () => {
    render(<ListSearch id="s" label="Ürün ara" value="ıstanbul" action="/review/published" />);
    const form = screen.getByRole("search", { name: "Ürün ara" });
    expect(form).toHaveAttribute("method", "GET");
    expect(screen.getByRole("searchbox", { name: "Ürün ara" })).toHaveValue("ıstanbul");
  });
  it("doluyken Temizle bağlantısı çizilir, korunan parametreler gizli alan olur", () => {
    render(
      <ListSearch
        id="s"
        label="Ürün ara"
        value="x"
        action="/review/published"
        keep={{ q: "x", aq: "y" }}
        name="aq"
        anchor="archived"
      />,
    );
    expect(screen.getByRole("link", { name: "Temizle" })).toHaveAttribute(
      "href",
      "/review/published?q=x#archived",
    );
    expect(document.querySelector('input[type="hidden"][name="q"]')).toHaveValue("x");
    expect(document.querySelector('input[type="hidden"][name="aq"]')).toBeNull();
  });
  it("boşken Temizle çizilmez", () => {
    render(<ListSearch id="s" label="Ürün ara" value="" action="/review/published" />);
    expect(screen.queryByRole("link", { name: "Temizle" })).toBeNull();
  });
});
