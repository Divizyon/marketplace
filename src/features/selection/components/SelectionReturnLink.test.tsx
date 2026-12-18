import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SelectionProductNotFound, SelectionReturnLink } from "./SelectionReturnLink";

const SELECTION = { id: "5e1ec710-0000-4000-8000-000000000001", title: "Demo Day" };

describe("SelectionReturnLink", () => {
  it("seçki sayfasına dönüş bağlantısı gösterir (AC-4.3.1-03)", () => {
    render(<SelectionReturnLink selection={SELECTION} />);
    expect(screen.getByRole("link", { name: "Demo Day seçkisine dön" })).toHaveAttribute(
      "href",
      `/selections/${SELECTION.id}`,
    );
  });

  it("kalkmış üründe 404 metnini dönüş bağlantısıyla gösterir (AC-4.3.1-04)", () => {
    render(<SelectionProductNotFound selection={SELECTION} />);
    expect(screen.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Demo Day seçkisine dön" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Vitrine dön" })).toHaveAttribute("href", "/");
  });
});
