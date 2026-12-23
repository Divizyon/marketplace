import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ok } from "@/shared/result";
import type { ShowcaseGridData } from "../grid-actions";
import type { ShowcaseQuery } from "../types";
import { ProductGridContent } from "./ProductGridContent";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../grid-actions", () => ({ load_showcase_grid: vi.fn() }));

function grid(
  query: Partial<ShowcaseQuery>,
  extra: Partial<Pick<ShowcaseGridData, "result" | "people">> = {},
): ShowcaseGridData {
  const empty = {
    category: [],
    maturity: [],
    platform: [],
    source: [],
    technology: [],
    sprint: [],
    period: [],
  };
  return {
    options: { ...empty, category: [{ value: "web", label: "Web" }] },
    query: { ...empty, q: "", sort: "newest", page: 1, ...query },
    result: ok({ products: [], hasNextPage: false }),
    sections: null,
    category_labels: new Map([["web", "Web"]]),
    covers: new Map(),
    icons: new Map(),
    periods: new Map(),
    views: null,
    people: [],
    ...extra,
  };
}

describe("ProductGridContent · liste üstü alan (AC-8.2.2-01, -02)", () => {
  it.each([
    ["ilk sayfa", {}, true],
    ["sıralama değişmiş ilk sayfa", { sort: "name" as const }, true],
    ["arama", { q: "iklim" }, false],
    ["filtre", { category: ["web"] }, false],
    ["ikinci sayfa", { page: 2 }, false],
  ])("%s", (_, query, visible) => {
    render(<ProductGridContent initial={grid(query)} intro={<p>koleksiyonlar</p>} />);
    expect(screen.queryByText("koleksiyonlar") !== null).toBe(visible);
  });
});

describe("ProductGridContent · ürün ve kişi arama grupları", () => {
  it("aramada Ürünler ve Kişiler ayrı gruplar halinde görünür, kişi profiline gider", () => {
    render(
      <ProductGridContent
        initial={grid(
          { q: "deniz" },
          {
            result: ok({
              products: [
                {
                  id: "p1",
                  slug: "deniz-harita",
                  name: "Deniz Harita",
                  summary: "Özet",
                  category: "web",
                  maturity: "live",
                },
              ],
              hasNextPage: false,
            }),
            people: [
              {
                user_id: "u1",
                name: "Deniz Kaya",
                headline: "Mobil Geliştirici",
                photo_url: null,
                profile_href: "/participants/u1",
              },
            ],
          },
        )}
      />,
    );

    const productsSection = screen.getByRole("region", { name: "Ürünler" });
    const peopleSection = screen.getByRole("region", { name: "Kişiler" });
    expect(within(productsSection).getByRole("link", { name: /^Deniz Harita,/ })).toHaveAttribute(
      "href",
      "/showcase/deniz-harita",
    );
    expect(within(peopleSection).getByRole("link", { name: /Deniz Kaya/ })).toHaveAttribute(
      "href",
      "/participants/u1",
    );
  });

  it("ürün ve kişi eşleşmezse birleşik boş durum mesajı gösterir", () => {
    render(<ProductGridContent initial={grid({ q: "bulunmayan" })} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Aramanızla eşleşen ürün veya kişi bulunamadı",
    );
  });
});
