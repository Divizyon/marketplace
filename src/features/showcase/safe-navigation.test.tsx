import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ok, type Result } from "@/shared/result";
import { ProductGridContent } from "./components/ProductGridContent";
import { load_showcase_grid, type ShowcaseGridData } from "./grid-actions";
import { sendSearchInput } from "./search-bridge";

vi.mock("./grid-actions", () => ({
  load_showcase_grid: vi.fn(),
}));

const fetch_grid = vi.mocked(load_showcase_grid);

// Vitrin ana listesinde görünür filtre yok (DESIGN.md · Vitrin); testler üst menüdeki aramayla gezinir.
const PERIOD = "00000000-0000-4000-8000-0000000000a1";
const QUERY = "harita";

function grid(q = ""): ShowcaseGridData {
  return {
    options: {
      category: [{ value: "web", label: "Web" }],
      maturity: [],
      platform: [],
      source: [],
      technology: [],
      sprint: [],
      period: [{ value: PERIOD, label: "2026 Güz", count: 3 }],
    },
    query: {
      q,
      category: [],
      maturity: [],
      platform: [],
      source: [],
      technology: [],
      sprint: [],
      period: [],
      sort: "newest",
      page: 1,
    },
    result: ok({ products: [], hasNextPage: false }),
    sections: null,
    category_labels: new Map([["web", "Web"]]),
    covers: new Map(),
    icons: new Map(),
    periods: new Map(),
    views: null,
  };
}

beforeEach(() => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  window.history.replaceState(null, "", "/");
  fetch_grid.mockReset();
});

/** Üst menüdeki kutudan Enter'la arama (SiteSearch → search-bridge → ShowcaseFilters). */
function search() {
  act(() => {
    sendSearchInput({ q: QUERY, submit: true });
  });
}

afterEach(() => vi.restoreAllMocks());

describe("vitrin bağlantı kesintisi", () => {
  it("istek düştüğünde seçimi korur ve Yeniden Dene ile tek geçmiş girdisi ekler", async () => {
    const first = Promise.withResolvers<Result<ShowcaseGridData>>();
    fetch_grid.mockReturnValueOnce(first.promise).mockResolvedValueOnce(ok(grid(QUERY)));
    const push = vi.spyOn(window.history, "pushState");
    render(<ProductGridContent initial={grid()} />);

    search();
    expect(fetch_grid).toHaveBeenCalledExactlyOnceWith(`?q=${QUERY}`);
    await act(async () => first.reject(new TypeError("Failed to fetch")));

    expect(screen.getByRole("alert")).toHaveTextContent("Bağlantı kesildi");
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }));
    await waitFor(() => expect(window.location.search).toBe(`?q=${QUERY}`));
    expect(fetch_grid).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("çevrimdışı isteği bağlantı gelince bir kez dener", async () => {
    const connection = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fetch_grid.mockResolvedValueOnce(ok(grid(QUERY)));
    render(<ProductGridContent initial={grid()} />);

    search();
    expect(fetch_grid).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Yeniden Dene" })).toBeVisible();

    connection.mockReturnValue(true);
    await act(async () => window.dispatchEvent(new Event("online")));
    expect(fetch_grid).toHaveBeenCalledExactlyOnceWith(`?q=${QUERY}`);
    expect(window.location.search).toBe(`?q=${QUERY}`);
  });

  it("geri gezinme eski isteği geçersiz kılar ve yeni geçmiş girdisi açmaz", async () => {
    const first = Promise.withResolvers<Result<ShowcaseGridData>>();
    fetch_grid.mockReturnValueOnce(first.promise).mockResolvedValueOnce(ok(grid()));
    const push = vi.spyOn(window.history, "pushState");
    render(<ProductGridContent initial={grid()} />);

    search();
    await act(async () => window.dispatchEvent(new PopStateEvent("popstate")));
    await act(async () => first.reject(new TypeError("Failed to fetch")));
    await act(async () => window.dispatchEvent(new Event("online")));

    expect(fetch_grid.mock.calls).toEqual([[`?q=${QUERY}`], [""]]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
