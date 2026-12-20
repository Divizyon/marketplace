import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { PosterProduct } from "./PosterStrip";
import { HERO_AUTOPLAY_MS, ShowcaseHero } from "./ShowcaseHero";

const products: PosterProduct[] = ["Bir", "İki", "Üç"].map((name, i) => ({
  id: `p${i}`,
  slug: `urun-${i}`,
  name,
  summary: "Sentetik özet.",
  category: "Deneme",
  maturity: null,
  cover: null,
}));

const WIDTH = 100;

/** Tarayıcı kaydırmasının taklidi: hedefe varır ve scrollend olayı verir. */
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, value: WIDTH });
  Element.prototype.scrollTo = vi.fn(function (
    this: HTMLElement,
    options?: ScrollToOptions | number,
  ) {
    if (typeof options !== "object") return;
    this.scrollLeft = options.left ?? 0;
    queueMicrotask(() => this.dispatchEvent(new Event("scrollend")));
  }) as never;
  window.matchMedia ??= vi.fn().mockReturnValue({ matches: false }) as never;
});

const current = () =>
  screen.getAllByRole("button").findIndex((dot) => dot.getAttribute("aria-current") === "true");

/** Her olay ayrı bir tekerlek hareketi olsun diye zaman damgası ileri atılır. */
let time = 1000;
const wheel = (track: Element, deltaY: number) => {
  const event = new WheelEvent("wheel", { deltaY, cancelable: true });
  Object.defineProperty(event, "timeStamp", { value: (time += 1000) });
  act(() => void track.dispatchEvent(event));
  return event.defaultPrevented;
};
const flush = () => act(async () => {});

describe("ShowcaseHero", () => {
  it("varsayılan olarak Yeni çıkanlar; Editörün seçtiklerinde bölüm adı ve etiket değişir (T-137)", () => {
    const { unmount } = render(<ShowcaseHero products={products} />);
    expect(screen.getByRole("region", { name: "Yeni çıkanlar" })).toBeTruthy();
    expect(screen.getAllByText("Yeni çıkan")).toHaveLength(3);
    unmount();

    render(<ShowcaseHero products={products} label="Editörün seçtikleri" flag="Editörün seçimi" />);
    expect(screen.getByRole("region", { name: "Editörün seçtikleri" })).toBeTruthy();
    expect(screen.getAllByText("Editörün seçimi")).toHaveLength(3);
    expect(screen.queryByText("Yeni çıkan")).toBeNull();
  });

  it("tekerlek afişler arasında birer geçer; uçlarda sayfa kaydırmasına izin verir", async () => {
    const { container } = render(<ShowcaseHero products={products} />);
    const track = container.querySelector("section > div")!;
    expect(current()).toBe(0);

    expect(wheel(track, -100)).toBe(false); // ilk afişte yukarı: sayfa kayar
    expect(wheel(track, 100)).toBe(true);
    await flush();
    expect(current()).toBe(1);
    expect(wheel(track, 100)).toBe(true);
    await flush();
    expect(current()).toBe(2);
    expect(wheel(track, 100)).toBe(false); // son afişte aşağı: sayfa kayar
    expect(current()).toBe(2);
  });

  it("noktalar doğrudan ürüne götürür ve yalnız görünen afiş etkileşime açıktır", async () => {
    render(<ShowcaseHero products={products} />);
    fireEvent.click(screen.getByRole("button", { name: "3. ürüne git: Üç" }));
    await flush();
    expect(current()).toBe(2);
    const slides = screen.getAllByRole("link", { hidden: true });
    expect(slides.map((slide) => slide.hasAttribute("inert"))).toEqual([true, true, false]);
  });

  describe("kendiliğinden geçiş", () => {
    afterEach(() => {
      vi.useRealTimers();
    });
    const tick = () => act(async () => void vi.advanceTimersByTime(HERO_AUTOPLAY_MS));

    it("5 saniyede bir sonraki afişe kayar, sondan başa döner (T-137)", async () => {
      vi.useFakeTimers();
      render(<ShowcaseHero products={products} />);
      await tick();
      expect(current()).toBe(1);
      await tick();
      expect(current()).toBe(2);
      await tick();
      expect(current()).toBe(0);
    });

    it("fare üstündeyken ve klavye odağı içindeyken durur", async () => {
      vi.useFakeTimers();
      render(<ShowcaseHero products={products} />);
      const region = screen.getByRole("region", { name: "Yeni çıkanlar" });

      fireEvent.mouseEnter(region);
      await tick();
      await tick();
      expect(current()).toBe(0);
      fireEvent.mouseLeave(region);
      await tick();
      expect(current()).toBe(1);

      act(() => screen.getByRole("button", { name: "1. ürüne git: Bir" }).focus());
      await tick();
      expect(current()).toBe(1);
      act(() => (document.activeElement as HTMLElement).blur());
      await tick();
      expect(current()).toBe(2);
    });

    it("ilk tur gizliyken (site intro'su) geçse de sonraki turda kaymaya başlar", async () => {
      vi.useFakeTimers();
      Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, value: 0 });
      try {
        render(<ShowcaseHero products={products} />);
        await tick();
        expect(current()).toBe(0);
      } finally {
        Object.defineProperty(HTMLElement.prototype, "clientWidth", {
          configurable: true,
          value: WIDTH,
        });
      }
      await tick();
      expect(current()).toBe(1);
    });

    it("tek afişte kaymaz", async () => {
      vi.useFakeTimers();
      render(<ShowcaseHero products={products.slice(0, 1)} />);
      await tick();
      expect(Element.prototype.scrollTo).not.toHaveBeenCalledWith(
        expect.objectContaining({ left: WIDTH }),
      );
    });
  });
});
