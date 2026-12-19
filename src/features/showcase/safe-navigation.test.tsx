import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ok, type Result } from "@/shared/result";
import { ProductGridContent } from "./components/ProductGridContent";
import { load_showcase_grid, type ShowcaseGridData } from "./grid-actions";

vi.mock("./grid-actions", () => ({
  load_showcase_grid: vi.fn(),
}));

const fetch_grid = vi.mocked(load_showcase_grid);

// Vitrin filtre satırında yalnız dönem seçilir (DESIGN.md · Vitrin); testler dönemle gezinir.
const PERIOD = "00000000-0000-4000-8000-0000000000a1";

function grid(period: string[] = []): ShowcaseGridData {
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
      q: "",
      category: [],
      maturity: [],
      platform: [],
      source: [],
      technology: [],
      sprint: [],
      period,
      sort: "newest",
      page: 1,
    },
    result: ok({ products: [], hasNextPage: false }),
    covers: new Map(),
    periods: new Map(),
    views: null,
  };
}

beforeEach(() => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  window.history.replaceState(null, "", "/");
  fetch_grid.mockReset();
});

afterEach(() => vi.restoreAllMocks());

describe("vitrin bağlantı kesintisi", () => {
  it("istek düştüğünde seçimi korur ve Yeniden Dene ile tek geçmiş girdisi ekler", async () => {
    const first = Promise.withResolvers<Result<ShowcaseGridData>>();
    fetch_grid.mockReturnValueOnce(first.promise).mockResolvedValueOnce(ok(grid([PERIOD])));
    const push = vi.spyOn(window.history, "pushState");
    render(<ProductGridContent initial={grid()} />);

    fireEvent.click(screen.getByRole("radio", { name: /^2026 Güz/ }));
    expect(fetch_grid).toHaveBeenCalledExactlyOnceWith(`?period=${PERIOD}`);
    await act(async () => first.reject(new TypeError("Failed to fetch")));

    expect(screen.getByRole("alert")).toHaveTextContent("Bağlantı kesildi");
    expect(screen.getByRole("radio", { name: /^2026 Güz/ })).toBeChecked();
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }));
    await waitFor(() => expect(window.location.search).toBe(`?period=${PERIOD}`));
    expect(fetch_grid).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("çevrimdışı isteği bağlantı gelince bir kez dener", async () => {
    const connection = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fetch_grid.mockResolvedValueOnce(ok(grid([PERIOD])));
    render(<ProductGridContent initial={grid()} />);

    fireEvent.click(screen.getByRole("radio", { name: /^2026 Güz/ }));
    expect(fetch_grid).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Yeniden Dene" })).toBeVisible();

    connection.mockReturnValue(true);
    await act(async () => window.dispatchEvent(new Event("online")));
    expect(fetch_grid).toHaveBeenCalledExactlyOnceWith(`?period=${PERIOD}`);
    expect(window.location.search).toBe(`?period=${PERIOD}`);
  });

  it("geri gezinme eski isteği geçersiz kılar ve yeni geçmiş girdisi açmaz", async () => {
    const first = Promise.withResolvers<Result<ShowcaseGridData>>();
    fetch_grid.mockReturnValueOnce(first.promise).mockResolvedValueOnce(ok(grid()));
    const push = vi.spyOn(window.history, "pushState");
    render(<ProductGridContent initial={grid()} />);

    fireEvent.click(screen.getByRole("radio", { name: /^2026 Güz/ }));
    await act(async () => window.dispatchEvent(new PopStateEvent("popstate")));
    await act(async () => first.reject(new TypeError("Failed to fetch")));
    await act(async () => window.dispatchEvent(new Event("online")));

    expect(fetch_grid.mock.calls).toEqual([[`?period=${PERIOD}`], [""]]);
    expect(screen.getByRole("radio", { name: /^2026 Güz/ })).not.toBeChecked();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
