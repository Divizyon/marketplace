import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FilterOptions, ShowcaseQuery } from "../types";
import { ShowcaseFilters } from "./ShowcaseFilters";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const options: FilterOptions = {
  category: [
    { value: "web", label: "Web" },
    { value: "mobile", label: "Mobil" },
  ],
  maturity: [
    { value: "demo", label: "Demo" },
    { value: "beta", label: "Beta" },
    { value: "live", label: "Yayında" },
    { value: "discontinued", label: "Durduruldu" },
  ],
  platform: [{ value: "ios", label: "iOS" }],
  source: [],
};

const empty: ShowcaseQuery = {
  category: [],
  maturity: [],
  platform: [],
  source: [],
  sort: "newest",
};

beforeEach(() => {
  push.mockClear();
});

describe("ShowcaseFilters", () => {
  it("filtreleri ve üç sıralama seçeneğini gösterir; seçeneği olmayan filtreyi gizler", () => {
    render(<ShowcaseFilters options={options} query={empty} />);

    expect(screen.getByRole("group", { name: "Kategori" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Olgunluk Seviyesi" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Platform" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Kaynak" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "En Yeni",
      "Son Güncellenen",
      "Ada Göre (A–Z)",
    ]);
  });

  it("adresteki seçimleri işaretli gösterir", () => {
    render(
      <ShowcaseFilters
        options={options}
        query={{ ...empty, category: ["mobile"], maturity: ["beta", "live"], sort: "updated" }}
      />,
    );

    expect(screen.getByRole("checkbox", { name: "Mobil" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Web" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Beta" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Yayında" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "Sırala" })).toHaveValue("updated");
  });

  it("kutu işaretlenince adresi hemen günceller ve geçmişe ekler (AC-3.4.1-01, -03)", () => {
    render(<ShowcaseFilters options={options} query={{ ...empty, category: ["web"] }} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Mobil" }));

    expect(push).toHaveBeenCalledExactlyOnceWith("/?category=web&category=mobile", {
      scroll: false,
    });
  });

  it("işaret kaldırılınca ve sıralama değişince yeni adrese gider", () => {
    render(<ShowcaseFilters options={options} query={{ ...empty, maturity: ["beta"] }} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Beta" }));
    expect(push).toHaveBeenLastCalledWith("/", { scroll: false });

    fireEvent.change(screen.getByRole("combobox", { name: "Sırala" }), {
      target: { value: "name" },
    });
    expect(push).toHaveBeenLastCalledWith("/?sort=name", { scroll: false });
  });
});
