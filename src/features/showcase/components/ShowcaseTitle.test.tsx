import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShowcaseTitle, parseMatrix } from "./ShowcaseTitle";

const realAnimate = HTMLElement.prototype.animate;
afterEach(() => {
  vi.unstubAllGlobals();
  HTMLElement.prototype.animate = realAnimate;
});

let frames: FrameRequestCallback[] = [];
/** Bekleyen kareleri bir tur çalıştırır (tur içinde istenen kareler sonraki tura kalır). */
function flushFrame() {
  const run = frames;
  frames = [];
  run.forEach((cb) => cb(0));
}

function scrollTo(y: number) {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
  act(() => {
    window.dispatchEvent(new Event("scroll"));
    flushFrame();
  });
}

describe("parseMatrix", () => {
  it("çeviri ve ölçeği okur, none kimliktir", () => {
    expect(parseMatrix("matrix(0.25, 0, 0, 0.25, -300, -12.5)")).toEqual({
      x: -300,
      y: -12.5,
      scale: 0.25,
    });
    expect(parseMatrix("none")).toEqual({ x: 0, y: 0, scale: 1 });
  });
});

describe("ShowcaseTitle", () => {
  it("Marketplace başlığını verir; kaydırınca köşeye varır, geri kaydırınca döner", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    // jsdom'da WAAPI yok: uçuş hemen biter.
    HTMLElement.prototype.animate = function () {
      return { finished: Promise.resolve(), cancel() {} } as unknown as Animation;
    };
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    render(
      <>
        <span data-brand-target />
        <ShowcaseTitle />
      </>,
    );
    const heading = screen.getByRole("heading", { level: 1, name: "Marketplace" });
    const header = heading.closest("header")!;
    expect(header.dataset.heroBrand).toBe("visible");
    scrollTo(30); // eşikler arası: değişmez
    expect(header.dataset.heroBrand).toBe("visible");
    scrollTo(400);
    expect(header.dataset.heroBrand).toBe("docking");
    expect(document.documentElement.dataset.heroBrand).toBe("docking");
    await act(async () => {}); // uçuş biter, köşe görseli çözülür ve alttaki köşe markası açılır
    expect(document.documentElement.dataset.heroBrand).toBe("docked");
    expect(header.dataset.heroBrand).toBe("docking"); // kopya henüz üstte, köşe çiziliyor
    act(() => flushFrame()); // 1. kare: köşe çizilir
    expect(header.dataset.heroBrand).toBe("docking");
    act(() => flushFrame()); // 2. kare: köşe birleştikten sonra kopya kalkar
    expect(header.dataset.heroBrand).toBe("docked");
    scrollTo(30);
    expect(header.dataset.heroBrand).toBe("docked");
    scrollTo(0);
    expect(header.dataset.heroBrand).toBe("undocking");
    await act(async () => {});
    expect(header.dataset.heroBrand).toBe("visible");
  });

  it("yerleşme sırasında yön değişirse eski settle yeni uçuşu erken bitirmez", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    const resolvers: Array<() => void> = [];
    HTMLElement.prototype.animate = function () {
      let resolve!: () => void;
      const finished = new Promise<void>((r) => {
        resolve = r;
      });
      resolvers.push(resolve);
      return { finished, cancel() {} } as unknown as Animation;
    };
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    render(
      <>
        <span data-brand-target />
        <ShowcaseTitle />
      </>,
    );
    const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
    // İlk testte mountedBefore=true olduğu için arriving undocking'i bitirelim
    if (header.dataset.heroBrand === "undocking") {
      resolvers.shift()?.();
      await act(async () => {});
    }
    expect(header.dataset.heroBrand).toBe("visible");
    // 1. aşağı kaydırma -> uçuş biter, settle rAF bekler
    scrollTo(400);
    expect(header.dataset.heroBrand).toBe("docking");
    resolvers.shift()?.();
    await act(async () => {});
    expect(document.documentElement.dataset.heroBrand).toBe("docked");
    // Settle rAF'leri dolmadan hızla yukarı, sonra tekrar aşağı kaydır
    scrollTo(0);
    expect(header.dataset.heroBrand).toBe("undocking");
    expect(document.documentElement.dataset.heroBrand).toBe("undocking");
    scrollTo(400);
    expect(header.dataset.heroBrand).toBe("docking");
    expect(document.documentElement.dataset.heroBrand).toBe("docking");
    // Eski settle rAF'leri koşsa bile yeni uçuş bitmeden docked olmamalı
    act(() => flushFrame());
    act(() => flushFrame());
    expect(header.dataset.heroBrand).toBe("docking");
    expect(document.documentElement.dataset.heroBrand).toBe("docking");
  });

  it("menüden Vitrin'e dönünce yazı köşeden gelir (ilk açılışta gelmez)", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    HTMLElement.prototype.animate = function () {
      return { finished: Promise.resolve(), cancel() {} } as unknown as Animation;
    };
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    const target = <span data-brand-target />;
    const first = render(
      <>
        {target}
        <ShowcaseTitle />
      </>,
    );
    first.unmount();
    render(
      <>
        {target}
        <ShowcaseTitle />
      </>,
    );
    const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
    expect(header.dataset.heroBrand).toBe("undocking");
    await act(async () => {});
    expect(header.dataset.heroBrand).toBe("visible");
  });
});
