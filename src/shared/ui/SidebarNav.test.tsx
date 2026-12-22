import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarNav, wheelOffset } from "./SidebarNav";

const usePathname = vi.fn(() => "/collections");
const useSearchParams = vi.fn(() => new URLSearchParams());

vi.mock("next/navigation", () => ({
  usePathname: () => usePathname(),
  useSearchParams: () => useSearchParams(),
}));

const REST = { dx: 0, dy: 0, scale: 1, squeeze: 1, dot: false };

describe("wheelOffset", () => {
  const H = 40;
  const W = 200;

  it("d=0: 0.3H sağa kayar, nokta açılır ve soldan sıkışır", () => {
    const out = wheelOffset(2, 2, 0, H, W);
    expect(out.dx).toBeCloseTo(0.3 * H);
    expect(out.dy).toBe(0);
    expect(out.scale).toBe(1);
    expect(out.dot).toBe(true);
    expect(out.squeeze).toBeCloseTo((W - 0.3 * H + 0.05 * H) / W);
  });

  it("d=1: 0.1H kayar, hovered satırdan ±0.025H uzaklaşır ve 1.008 ölçeklenir", () => {
    const above = wheelOffset(1, 2, 0, H, W);
    const below = wheelOffset(3, 2, 0, H, W);
    const expectedSqueeze = (W - 0.1 * H + 0.05 * H) / W;

    expect(above.dx).toBeCloseTo(0.1 * H);
    expect(above.dy).toBeCloseTo(-0.025 * H);
    expect(above.scale).toBe(1.008);
    expect(above.squeeze).toBeCloseTo(expectedSqueeze);
    expect(above.dot).toBe(false);

    expect(below.dx).toBeCloseTo(0.1 * H);
    expect(below.dy).toBeCloseTo(0.025 * H);
    expect(below.scale).toBe(1.008);
    expect(below.squeeze).toBeCloseTo(expectedSqueeze);
    expect(below.dot).toBe(false);
  });

  it("d=2: 0.05H kayar, ±0.01H uzaklaşır, ölçek 1 ve sıkışma yok", () => {
    const above = wheelOffset(0, 2, 4, H, W);
    const below = wheelOffset(4, 2, 0, H, W);

    expect(above.dx).toBeCloseTo(0.05 * H);
    expect(above.dy).toBeCloseTo(-0.01 * H);
    expect(above.scale).toBe(1);
    expect(above.squeeze).toBeCloseTo(1);
    expect(above.dot).toBe(false);

    expect(below.dx).toBeCloseTo(0.05 * H);
    expect(below.dy).toBeCloseTo(0.01 * H);
    expect(below.scale).toBe(1);
    expect(below.squeeze).toBeCloseTo(1);
    expect(below.dot).toBe(false);
  });

  it("d>=3 yerinde kalır", () => {
    expect(wheelOffset(0, 3, 1, H, W)).toEqual(REST);
    expect(wheelOffset(4, 1, 0, H, W)).toEqual(REST);
  });

  it("hovered === selected veya hovered === -1 iken tüm satırlar yerinde kalır", () => {
    expect(wheelOffset(2, 2, 2, H, W)).toEqual(REST);
    expect(wheelOffset(1, 2, 2, H, W)).toEqual(REST);
    expect(wheelOffset(2, -1, 0, H, W)).toEqual(REST);
  });

  it("W <= 0 iken sıkışma 1 döner", () => {
    expect(wheelOffset(2, 2, 0, H, 0).squeeze).toBe(1);
  });
});

describe("SidebarNav", () => {
  beforeEach(() => {
    usePathname.mockReturnValue("/collections");
    useSearchParams.mockReturnValue(new URLSearchParams());
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("etkin yol için aria-current='page' koyar ve başka satıra fareyle gelince data-hovered ekler", () => {
    render(<SidebarNav />);

    const collections = screen.getByRole("link", { name: "Koleksiyonlar" });
    const categories = screen.getByRole("link", { name: "Kategoriler" });
    expect(collections).toHaveAttribute("aria-current", "page");
    expect(categories).not.toHaveAttribute("aria-current");
    expect(categories).not.toHaveAttribute("data-hovered");

    const row = categories.closest("li")!;
    fireEvent.pointerEnter(row, { pointerType: "mouse" });
    expect(categories).toHaveAttribute("data-hovered", "true");
    expect(collections).not.toHaveAttribute("data-hovered");

    fireEvent.pointerLeave(row.closest("ul")!);
    expect(categories).not.toHaveAttribute("data-hovered");
  });

  it("seçili satıra veya dokunmatik girişle gelinince data-hovered eklemez", () => {
    render(<SidebarNav />);

    const collections = screen.getByRole("link", { name: "Koleksiyonlar" });
    const vitrin = screen.getByRole("link", { name: "Vitrin" });

    fireEvent.pointerEnter(collections.closest("li")!, { pointerType: "mouse" });
    expect(collections).not.toHaveAttribute("data-hovered");

    fireEvent.pointerEnter(vitrin.closest("li")!, { pointerType: "touch" });
    expect(vitrin).not.toHaveAttribute("data-hovered");
  });

  it("Keşfet'te Vitrin'den hemen sonra tek Trendler satırı, en sonda Listeler durur (T-200)", () => {
    render(<SidebarNav signedIn />);

    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Vitrin",
      "Trendler",
      "Kategoriler",
      "Koleksiyonlar",
      "İstatistikler",
      "Listeler",
      "Kaydettiklerin",
      "Son baktıkların",
    ]);
    expect(screen.getByRole("link", { name: "Trendler" })).toHaveAttribute("href", "/top");
    expect(screen.getByRole("link", { name: "Listeler" })).toHaveAttribute("href", "/lists");
  });

  it.each([
    ["", "Trendler"],
    ["chart=bakilan", "Trendler"],
    ["chart=begenilen&category=web", "Trendler"],
    ["chart=yeni", "Vitrin"],
    ["chart=guncel", "Vitrin"],
  ])("/top?%s açıkken yalnız %s seçilidir (T-200)", (query, label) => {
    usePathname.mockReturnValue("/top");
    useSearchParams.mockReturnValue(new URLSearchParams(query));
    render(<SidebarNav />);

    const current = screen.getAllByRole("link").filter((l) => l.hasAttribute("aria-current"));
    expect(current.map((link) => link.textContent)).toEqual([label]);
  });

  describe("kişisel listeler (T-153)", () => {
    const labels = () => screen.getAllByRole("link").map((link) => link.textContent);

    it("varsayılan (girişsiz): Kaydettiklerin ve Son baktıkların çizilmez", () => {
      render(<SidebarNav />);

      expect(screen.queryByRole("link", { name: "Kaydettiklerin" })).toBeNull();
      expect(screen.queryByRole("link", { name: "Son baktıkların" })).toBeNull();
    });

    it("girişli: kayıt sayısına bakmadan ikisi de listelerin sonunda, bu sırayla durur", () => {
      render(<SidebarNav signedIn />);

      expect(labels().slice(-2)).toEqual(["Kaydettiklerin", "Son baktıkların"]);
    });

    it("Listelerin başlığı yalnız girişte ve Kaydettiklerin'in önünde çizilir", () => {
      const { rerender } = render(<SidebarNav />);
      expect(screen.queryByText("Listelerin")).toBeNull();

      rerender(<SidebarNav signedIn />);
      expect(screen.getByText("Listelerin").nextElementSibling).toContainElement(
        screen.getByRole("link", { name: "Kaydettiklerin" }),
      );
    });

    it("seçili satır süzülmüş listeye göre bulunur", () => {
      usePathname.mockReturnValue("/recent");
      render(<SidebarNav signedIn />);

      expect(screen.getByRole("link", { name: "Son baktıkların" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });
  });

  describe("daraltılmış kenar çubuğu (T-158)", () => {
    afterEach(() => {
      delete document.documentElement.dataset.sidebar;
    });

    it("açık halde linklere title eklemez, etiket görünürdür", () => {
      render(<SidebarNav collapsed={false} />);

      const collections = screen.getByRole("link", { name: "Koleksiyonlar" });
      expect(collections).not.toHaveAttribute("title");
      expect(screen.getByText("Koleksiyonlar")).toBeVisible();
    });

    it("kapalı halde etiket gizlenir, her linkte title ve aria-label bulunur, etkin vurgu korunur", () => {
      render(<SidebarNav collapsed />);

      const collections = screen.getByRole("link", { name: "Koleksiyonlar" });
      const categories = screen.getByRole("link", { name: "Kategoriler" });

      expect(collections).toHaveAttribute("title", "Koleksiyonlar");
      expect(collections).toHaveAttribute("aria-label", "Koleksiyonlar");
      expect(collections).toHaveAttribute("aria-current", "page");
      expect(categories).toHaveAttribute("title", "Kategoriler");
      expect(categories).toHaveAttribute("aria-label", "Kategoriler");
      expect(screen.getByText("Koleksiyonlar")).not.toBeVisible();
      expect(screen.getByText("Kategoriler")).not.toBeVisible();
    });

    it("prop verilmediğinde html[data-sidebar='collapsed'] durumunu okur", () => {
      document.documentElement.dataset.sidebar = "collapsed";
      render(<SidebarNav />);

      const vitrin = screen.getByRole("link", { name: "Vitrin" });
      expect(vitrin).toHaveAttribute("title", "Vitrin");
      expect(screen.getByText("Vitrin")).not.toBeVisible();
    });
  });
});
