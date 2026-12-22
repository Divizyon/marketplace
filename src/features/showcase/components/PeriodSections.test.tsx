import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/shared/result";
import {
  load_showcase_period_section,
  type PeriodSectionChunk,
  type PeriodSections as Sections,
} from "../grid-actions";
import type { PeriodSection, ShowcaseProduct } from "../types";
import { PeriodSections } from "./PeriodSections";

vi.mock("../grid-actions", () => ({ load_showcase_period_section: vi.fn() }));

const load = vi.mocked(load_showcase_period_section);

/** jsdom'da IntersectionObserver yok: gözlemcileri yakalayıp görünürlüğü elle bildiririz. */
const observers: { callback: IntersectionObserverCallback; disconnected: boolean }[] = [];
class FakeObserver {
  entry: { callback: IntersectionObserverCallback; disconnected: boolean };
  constructor(callback: IntersectionObserverCallback) {
    this.entry = { callback, disconnected: false };
    observers.push(this.entry);
  }
  observe() {}
  unobserve() {}
  disconnect() {
    this.entry.disconnected = true;
  }
  takeRecords() {
    return [];
  }
}

/** Etkin gözlemciye "tetikleyici görünür" bildirir. */
function reachEnd() {
  const active = observers.filter((o) => !o.disconnected).at(-1);
  if (!active) throw new Error("etkin gözlemci yok");
  act(() => {
    active.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });
}

function product(id: string, maturity: ShowcaseProduct["maturity"]): ShowcaseProduct {
  return { id, slug: id, name: `Ürün ${id}`, summary: "", category: "web", maturity };
}

function section(id: string, name: string, products: ShowcaseProduct[]): PeriodSection {
  return { period_id: id, name, products };
}

const FIRST = section("d1", "2026 Güz", [product("a", "demo"), product("b", null)]);
const SECOND = section("d2", "2025 Bahar", [product("c", "demo")]);

function chunk(next: PeriodSection | null, next_index: number | null): Result<PeriodSectionChunk> {
  return ok({ section: next, next_index, covers: new Map(), icons: new Map(), views: null });
}

function renderSections(initial: Sections) {
  return render(
    <PeriodSections
      initial={initial}
      covers={new Map()}
      icons={new Map()}
      views={null}
      categoryLabels={new Map([["web", "Web"]])}
    />,
  );
}

beforeEach(() => {
  observers.length = 0;
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  window.history.replaceState(null, "", "/?category=web&category=mobile");
  load.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PeriodSections", () => {
  it("dönem adı başlıktır; altında yalnız dolu olgunluk grupları durur", () => {
    renderSections({ items: [FIRST], next_index: null });

    const region = screen.getByRole("region", { name: "2026 Güz" });
    expect(within(region).getByRole("heading", { level: 3, name: "2026 Güz" })).toBeVisible();
    expect(
      within(region)
        .getAllByRole("heading", { level: 4 })
        .map((h) => h.textContent),
    ).toEqual(["Demolar", "Diğerleri"]);
    expect(screen.queryByText("Beta sürümündekiler")).not.toBeInTheDocument();
  });

  it("dönem bölümlerinde grup başlığı kimlikleri tekildir", () => {
    renderSections({ items: [FIRST, SECOND], next_index: null });

    const ids = screen.getAllByRole("heading", { level: 4 }).map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("liste sonuna yaklaşınca sıradaki dönem adresteki seçimle istenir ve altına eklenir", async () => {
    load.mockResolvedValueOnce(chunk(SECOND, null));
    renderSections({ items: [FIRST], next_index: 1 });

    reachEnd();
    expect(load).toHaveBeenCalledExactlyOnceWith("?category=web&category=mobile", 1);
    expect(screen.getByRole("status")).toHaveTextContent("Dönem yükleniyor…");

    expect(await screen.findByRole("region", { name: "2025 Bahar" })).toBeVisible();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "2026 Güz",
      "2025 Bahar",
    ]);
    // Dönem kalmadı: tetikleyici ve gösterge kalkar.
    expect(document.querySelector("[data-period-trigger]")).toBeNull();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("tetikleyici art arda bildirse de aynı dönem bir kez istenir", async () => {
    const pending = Promise.withResolvers<Result<PeriodSectionChunk>>();
    load.mockReturnValueOnce(pending.promise);
    renderSections({ items: [FIRST], next_index: 1 });

    const active = observers.at(-1)!;
    act(() => {
      const entries = [{ isIntersecting: true } as IntersectionObserverEntry];
      active.callback(entries, {} as IntersectionObserver);
      active.callback(entries, {} as IntersectionObserver);
    });
    expect(load).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve(chunk(SECOND, null)));
  });

  it("hata olursa mesaj ve Yeniden Dene çıkar; yeniden deneyince dönem gelir", async () => {
    load
      .mockResolvedValueOnce(fail("Ürünler şu an yüklenemiyor."))
      .mockResolvedValueOnce(chunk(SECOND, null));
    renderSections({ items: [FIRST], next_index: 1 });

    reachEnd();
    expect(await screen.findByRole("alert")).toHaveTextContent("Ürünler şu an yüklenemiyor.");

    fireEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }));
    expect(await screen.findByRole("region", { name: "2025 Bahar" })).toBeVisible();
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("çevrimdışıyken istek gitmez, bağlantı hatası gösterilir", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    renderSections({ items: [FIRST], next_index: 1 });

    reachEnd();
    expect(await screen.findByRole("alert")).toHaveTextContent("Bağlantı kesildi");
    expect(load).not.toHaveBeenCalled();
  });

  it("kalan dönemlerin hepsi boşsa bölüm eklenmez, tetikleyici kalkar", async () => {
    load.mockResolvedValueOnce(chunk(null, null));
    renderSections({ items: [FIRST], next_index: 1 });

    reachEnd();
    await waitFor(() => expect(document.querySelector("[data-period-trigger]")).toBeNull());
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(1);
  });

  it("dönemler görüntülenmeye göre sıralanır; sonradan yüklenen dönem de sıralı gelir", async () => {
    const later = section("d2", "2025 Bahar", [product("c", "demo"), product("d", "demo")]);
    load.mockResolvedValueOnce(
      ok({
        section: later,
        next_index: null,
        covers: new Map([["d", "https://ornek.test/d-kapak.jpg"]]),
        icons: new Map([["d", "https://ornek.test/d-logo.png"]]),
        views: new Map([["d", 4]]),
      }),
    );
    render(
      <PeriodSections
        initial={{ items: [FIRST], next_index: 1 }}
        covers={new Map()}
        icons={new Map()}
        views={new Map([["a", 1]])}
        categoryLabels={new Map([["web", "Web"]])}
      />,
    );

    reachEnd();
    const region = await screen.findByRole("region", { name: "2025 Bahar" });
    expect(
      within(region)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/showcase/d", "/showcase/c"]);
    // Yeni dönemin kapağı da logosu da gelir.
    expect([...region.querySelectorAll("img")].map((img) => img.getAttribute("src"))).toEqual([
      "https://ornek.test/d-kapak.jpg",
      "https://ornek.test/d-logo.png",
    ]);
  });

  it("dönem 12'şerlik numaralı sayfalara bölünür; sayfa değişince dönem başına dönülür", () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const many = Array.from({ length: 30 }, (_, i) => product(`u${i}`, "demo"));
    renderSections({ items: [section("d1", "2026 Güz", many), SECOND], next_index: null });
    const region = within(screen.getByRole("region", { name: "2026 Güz" }));
    const pages = within(region.getByRole("navigation", { name: "2026 Güz sayfaları" }));
    const hrefs = () => region.getAllByRole("link").map((link) => link.getAttribute("href"));

    expect(hrefs()).toEqual(many.slice(0, 12).map((p) => `/showcase/${p.slug}`));
    expect(pages.getByRole("button", { name: "Sayfa 1" })).toHaveAttribute("aria-current", "page");
    expect(pages.getByRole("button", { name: "Önceki sayfa" })).toBeDisabled();

    fireEvent.click(pages.getByRole("button", { name: "Sayfa 3" }));
    expect(hrefs()).toEqual(many.slice(24).map((p) => `/showcase/${p.slug}`));
    expect(pages.getByRole("button", { name: "Sonraki sayfa" })).toBeDisabled();
    expect(scrolled).toHaveBeenCalledOnce();

    fireEvent.click(pages.getByRole("button", { name: "Önceki sayfa" }));
    expect(hrefs()).toEqual(many.slice(12, 24).map((p) => `/showcase/${p.slug}`));
    // Tek sayfalık dönemde sayfa numarası çizilmez.
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
  });

  it("filtre değişince dönem ilk sayfasına döner", () => {
    const many = Array.from({ length: 30 }, (_, i) => product(`u${i}`, "demo"));
    const sections = (): Sections => ({
      items: [section("d1", "2026 Güz", many)],
      next_index: null,
    });
    Element.prototype.scrollIntoView = vi.fn();
    const props = { covers: new Map(), icons: new Map(), views: null, categoryLabels: new Map() };
    const { rerender } = render(<PeriodSections initial={sections()} {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Sayfa 3" }));
    expect(screen.getAllByRole("link")).toHaveLength(6);

    rerender(<PeriodSections initial={sections()} {...props} />);
    expect(screen.getAllByRole("link")).toHaveLength(12);
  });

  it("adreste sıralama seçiliyse sunucunun sırası korunur", () => {
    render(
      <PeriodSections
        initial={{
          items: [section("d1", "2026 Güz", [product("a", "demo"), product("b", "demo")])],
          next_index: null,
        }}
        covers={new Map()}
        icons={new Map()}
        views={new Map([["b", 9]])}
        categoryLabels={new Map()}
        sortByViews={false}
      />,
    );
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/showcase/a",
      "/showcase/b",
    ]);
  });

  it("filtre değişince (yeni ilk veri) liste ilk dönemden yeniden kurulur; eski yanıt yazılmaz", async () => {
    const pending = Promise.withResolvers<Result<PeriodSectionChunk>>();
    load.mockReturnValueOnce(pending.promise);
    const { rerender } = renderSections({ items: [FIRST], next_index: 1 });

    reachEnd();
    const filtered = section("d1", "2026 Güz", [product("z", "demo")]);
    rerender(
      <PeriodSections
        initial={{ items: [filtered], next_index: null }}
        covers={new Map()}
        icons={new Map()}
        views={null}
        categoryLabels={new Map([["web", "Web"]])}
      />,
    );
    await act(async () => pending.resolve(chunk(SECOND, null)));

    expect(screen.queryByRole("region", { name: "2025 Bahar" })).not.toBeInTheDocument();
    expect(screen.getByText("Ürün z")).toBeInTheDocument();
    expect(screen.queryByText("Ürün a")).not.toBeInTheDocument();
  });
});
