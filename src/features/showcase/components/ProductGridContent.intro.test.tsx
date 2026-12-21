import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ok } from "@/shared/result";
import type { ShowcaseGridData } from "../grid-actions";
import type { ShowcaseQuery } from "../types";
import { ProductGridContent } from "./ProductGridContent";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../grid-actions", () => ({ load_showcase_grid: vi.fn() }));

function grid(query: Partial<ShowcaseQuery>): ShowcaseGridData {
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
    covers: new Map(),
    periods: new Map(),
    views: null,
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
