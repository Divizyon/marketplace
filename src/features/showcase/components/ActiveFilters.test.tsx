import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FilterOptions, ShowcaseQuery } from "../types";
import { ActiveFilters } from "./ActiveFilters";

const options: FilterOptions = {
  category: [
    { value: "web", label: "Web" },
    { value: "mobile", label: "Mobil" },
  ],
  maturity: [{ value: "beta", label: "Beta" }],
  platform: [],
  source: [{ value: "hackathon", label: "Hackathon" }],
  technology: [{ value: "next_js", label: "Next.js" }],
};

const empty: ShowcaseQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  source: [],
  technology: [],
  sort: "newest",
  page: 1,
};

describe("ActiveFilters (AC-3.4.1-02)", () => {
  it("filtre seçili değilse hiçbir şey göstermez", () => {
    const { container } = render(
      <ActiveFilters options={options} query={{ ...empty, sort: "name" }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("her seçimi etiket adıyla gösterir; etiket yalnızca kendi değerini kaldırır", () => {
    render(
      <ActiveFilters
        options={options}
        query={{ ...empty, category: ["web", "mobile"], maturity: ["beta"], sort: "updated" }}
      />,
    );

    expect(screen.getByRole("link", { name: "Kategori: Web filtresini kaldır" })).toHaveAttribute(
      "href",
      "/?category=mobile&maturity=beta&sort=updated",
    );
    expect(
      screen.getByRole("link", { name: "Olgunluk Seviyesi: Beta filtresini kaldır" }),
    ).toHaveAttribute("href", "/?category=web&category=mobile&sort=updated");
    expect(screen.getByRole("link", { name: "Kategori: Mobil filtresini kaldır" })).toBeVisible();
  });

  it("teknoloji seçimini sözlük adıyla gösterir; etiket yalnızca onu kaldırır (T-061)", () => {
    render(
      <ActiveFilters
        options={options}
        query={{ ...empty, category: ["web"], technology: ["next_js"] }}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Teknoloji: Next.js filtresini kaldır" }),
    ).toHaveAttribute("href", "/?category=web");
  });

  it("Filtreleri Temizle tüm filtreleri kaldırır, sıralamayı korur", () => {
    render(
      <ActiveFilters options={options} query={{ ...empty, source: ["hackathon"], sort: "name" }} />,
    );

    expect(screen.getByRole("link", { name: "Filtreleri Temizle" })).toHaveAttribute(
      "href",
      "/?sort=name",
    );
  });

  it("arama metnini etiket olarak gösterir; etiket yalnızca aramayı kaldırır", () => {
    render(
      <ActiveFilters options={options} query={{ ...empty, q: "harita", category: ["web"] }} />,
    );

    expect(screen.getByRole("link", { name: "Arama: harita aramasını kaldır" })).toHaveAttribute(
      "href",
      "/?category=web",
    );
    expect(screen.getByRole("link", { name: "Filtreleri Temizle" })).toHaveAttribute(
      "href",
      "/?q=harita",
    );
  });

  it("yalnızca arama varsa Filtreleri Temizle göstermez", () => {
    render(<ActiveFilters options={options} query={{ ...empty, q: "harita" }} />);

    expect(screen.getByRole("link", { name: "Arama: harita aramasını kaldır" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Filtreleri Temizle" })).not.toBeInTheDocument();
  });
});
