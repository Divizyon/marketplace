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
};

const empty: ShowcaseQuery = {
  category: [],
  maturity: [],
  platform: [],
  source: [],
  sort: "newest",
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

  it("Filtreleri Temizle tüm filtreleri kaldırır, sıralamayı korur", () => {
    render(
      <ActiveFilters options={options} query={{ ...empty, source: ["hackathon"], sort: "name" }} />,
    );

    expect(screen.getByRole("link", { name: "Filtreleri Temizle" })).toHaveAttribute(
      "href",
      "/?sort=name",
    );
  });
});
