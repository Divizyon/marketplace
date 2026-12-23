import { readFileSync } from "node:fs";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CategoryUnits } from "./CategoryUnits";

// Next, history.replaceState'i useSearchParams'a yansıtır; testte adres doğrudan okunur.
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const GROUPS = [
  { unit: "yazilim", label: "Yazılım", content: <p>Web</p> },
  { unit: "yeni_medya", label: "Yeni Medya", content: <p>Video</p> },
  { unit: "animasyon", label: "Animasyon", content: <p>2D</p> },
] as const;
const view = <CategoryUnits unit={null} groups={GROUPS} rest={<p>Birimsiz</p>} />;

const scrollIntoView = vi.fn();
const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;

/** Çubuğun altı ile kartların başının ekrandaki yeri. */
function place({ barBottom, cardsTop }: { barBottom: number; cardsTop: number }) {
  const bar = screen.getByRole("navigation", { name: "Birimler" });
  const panels = bar.nextElementSibling as HTMLElement;
  bar.getBoundingClientRect = () => rect(0, barBottom);
  panels.getBoundingClientRect = () => rect(cardsTop, cardsTop + 900);
  panels.scrollIntoView = scrollIntoView;
}

describe("CategoryUnits", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/categories");
    document.cookie = "birim=yeni_medya; path=/";
    scrollIntoView.mockClear();
  });
  afterEach(() => {
    document.cookie = "birim=; max-age=0; path=/";
  });

  it("yalnız yazılı üç düğme; Tümü ve ikon yok, seçilide aria-current", () => {
    render(view);
    const nav = screen.getByRole("navigation", { name: "Birimler" });
    const tabs = within(nav).getAllByRole("link");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Yazılım", "Yeni Medya", "Animasyon"]);
    expect(nav.querySelector("svg, img")).toBeNull();
    expect(tabs.map((tab) => tab.getAttribute("aria-current"))).toEqual(["true", null, null]);
    expect(tabs[2]).toHaveAttribute("href", "/categories?sekme=animasyon");
  });

  it("yalnız seçili bölüm görünür; birimsiz kategoriler her sekmede sonda", () => {
    window.history.replaceState(null, "", "/categories?sekme=animasyon");
    render(view);
    expect(screen.getByText("2D")).toBeVisible();
    expect(screen.getByText("Web")).not.toBeVisible();
    expect(screen.getByText("Video")).not.toBeVisible();
    expect(screen.getByText("Birimsiz")).toBeVisible();
    expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-labelledby"))).toEqual([
      "unit-animasyon",
    ]);
  });

  it("hidden özniteliği modülde güvencededir", () => {
    const css = readFileSync("src/features/showcase/components/CategoryUnits.module.css", "utf8");
    expect(css).toMatch(/\.panel\[hidden\]\s*\{\s*display: none;/);
  });

  it("tıklayınca bölüm ve adres değişir; geçmiş uzamaz, birim çerezi değişmez", () => {
    const { rerender } = render(view);
    const length = window.history.length;
    fireEvent.click(screen.getByRole("link", { name: "Animasyon" }));
    rerender(<CategoryUnits unit={null} groups={GROUPS} />);

    expect(window.location.search).toBe("?sekme=animasyon");
    expect(window.history.length).toBe(length);
    expect(document.cookie).toBe("birim=yeni_medya");
    expect(screen.getByText("2D")).toBeVisible();
    expect(screen.getByText("Web")).not.toBeVisible();
    expect(screen.getByRole("link", { name: "Animasyon" })).toHaveAttribute("aria-current", "true");
  });

  it("kartların başı çubuğun altında kaldıysa anında oraya döner", () => {
    render(view);
    place({ barBottom: 68, cardsTop: -400 });
    fireEvent.click(screen.getByRole("link", { name: "Animasyon" }));
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: "start", behavior: "instant" });
  });

  it("kaydırılmamış sayfa oynamaz", () => {
    render(view);
    place({ barBottom: 268, cardsTop: 268 });
    fireEvent.click(screen.getByRole("link", { name: "Animasyon" }));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
