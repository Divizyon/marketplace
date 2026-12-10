import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pagination } from "./Pagination";

describe("Pagination", () => {
  it("tek sayfalık listede çizilmez", () => {
    render(<Pagination page={1} previousHref={null} nextHref={null} />);

    expect(screen.queryByRole("navigation", { name: "Sayfalama" })).not.toBeInTheDocument();
  });

  it("1. sayfada yalnızca Sonraki bağlantısı vardır", () => {
    render(<Pagination page={1} previousHref={null} nextHref="/?page=2" />);

    const nav = screen.getByRole("navigation", { name: "Sayfalama" });
    expect(within(nav).getAllByRole("link")).toHaveLength(1);
    expect(within(nav).getByRole("link", { name: "Sonraki" })).toHaveAttribute("href", "/?page=2");
    expect(within(nav).getByText("Sayfa 1")).toHaveAttribute("aria-current", "page");
  });

  it("ara sayfada iki bağlantı da vardır ve filtreli adresi korur", () => {
    render(<Pagination page={2} previousHref="/?category=web" nextHref="/?category=web&page=3" />);

    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute("href", "/?category=web");
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/?category=web&page=3",
    );
    expect(screen.getByText("Sayfa 2")).toBeVisible();
  });

  it("son sayfada yalnızca Önceki bağlantısı vardır", () => {
    render(<Pagination page={3} previousHref="/?page=2" nextHref={null} />);

    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute("href", "/?page=2");
    expect(screen.queryByRole("link", { name: "Sonraki" })).not.toBeInTheDocument();
  });
});
