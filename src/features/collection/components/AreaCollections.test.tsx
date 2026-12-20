import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AreaCollectionData } from "../discovery-queries";
import { AREA_AUTOPLAY_MS, AREA_AUTOPLAY_OFFSET_MS, AreaCollections } from "./AreaCollections";
import theme from "./CollectionTheme.module.css";

const base = {
  description: null,
  color_theme: null,
  cover_path: null,
  cover_url: null,
  products: [],
} satisfies Partial<AreaCollectionData>;

const collections: AreaCollectionData[] = [
  { ...base, id: "a1", slug: "kod-1", title: "Kod atölyesi", area: "yazilim" },
  {
    ...base,
    id: "a2",
    slug: "medya-2",
    title: "Video haritalama",
    area: "yeni_medya",
    color_theme: "dark",
  },
  { ...base, id: "a3", slug: "anim-3", title: "Dijital insan", area: "animasyon" },
];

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
});

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const current = () =>
  screen.getAllByRole("button").findIndex((dot) => dot.getAttribute("aria-current") === "true");
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

describe("AreaCollections", () => {
  it("her kartta alan etiketi, başlık ve koleksiyon bağlantısı vardır; tema karta uygulanır", () => {
    const { container } = render(<AreaCollections collections={collections} />);
    const region = screen.getByRole("region", { name: "Alanların koleksiyonları" });
    expect(within(region).getByText("Yazılım")).toBeTruthy();
    expect(within(region).getByText("Yeni Medya")).toBeTruthy();
    expect(within(region).getByText("Animasyon")).toBeTruthy();
    const slides = container.querySelectorAll("article");
    expect([...slides].map((slide) => slide.classList.contains(theme.dark))).toEqual([
      false,
      true,
      false,
    ]);
    expect([...slides].map((slide) => slide.hasAttribute("inert"))).toEqual([false, true, true]);
  });

  it("ilk geçiş karuselden yarım tur sonra, sonra 5 saniyede bir; sondan başa döner (T-137)", async () => {
    render(<AreaCollections collections={collections} />);
    await wait(AREA_AUTOPLAY_MS);
    expect(current()).toBe(0);
    await wait(AREA_AUTOPLAY_OFFSET_MS);
    expect(current()).toBe(1);
    await wait(AREA_AUTOPLAY_MS);
    expect(current()).toBe(2);
    await wait(AREA_AUTOPLAY_MS);
    expect(current()).toBe(0);
  });

  it("ilk tur gizliyken (site intro'su) geçse de sonraki turda kaymaya başlar", async () => {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, value: 0 });
    try {
      render(<AreaCollections collections={collections} />);
      await wait(AREA_AUTOPLAY_MS + AREA_AUTOPLAY_OFFSET_MS);
      expect(current()).toBe(0);
    } finally {
      Object.defineProperty(HTMLElement.prototype, "clientWidth", {
        configurable: true,
        value: WIDTH,
      });
    }
    await wait(AREA_AUTOPLAY_MS + AREA_AUTOPLAY_OFFSET_MS);
    expect(current()).toBe(1);
  });

  it("fare üstündeyken kaymaz; noktalar doğrudan karta götürür", async () => {
    render(<AreaCollections collections={collections} />);
    const region = screen.getByRole("region", { name: "Alanların koleksiyonları" });
    fireEvent.mouseEnter(region);
    await wait(AREA_AUTOPLAY_MS * 3);
    expect(current()).toBe(0);

    fireEvent.click(
      screen.getByRole("button", { name: "Animasyon koleksiyonuna git: Dijital insan" }),
    );
    await wait(0);
    expect(current()).toBe(2);

    fireEvent.mouseLeave(region);
    await wait(AREA_AUTOPLAY_MS);
    expect(current()).toBe(0);
  });

  it("tek koleksiyonda nokta yoktur ve kaymaz", async () => {
    render(<AreaCollections collections={collections.slice(0, 1)} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("heading", { name: "Kod atölyesi" })).toBeTruthy();
  });
});
