import { afterEach, describe, expect, it, vi } from "vitest";
import { INTRO_HOLD_SCRIPT } from "./SiteIntro";
import { resolveDark } from "./site-intro";

const media = (matches: (q: string) => boolean) =>
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: matches(q) }) as MediaQueryList);

afterEach(() => {
  sessionStorage.clear();
  delete document.documentElement.dataset.intro;
  delete document.documentElement.dataset.introRun;
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe("SiteIntro", () => {
  it("tema: elle seçim sistemi ezer, seçim yoksa sistem teması", () => {
    media((q) => q.includes("dark"));
    expect(resolveDark()).toBe(true);
    document.documentElement.dataset.theme = "light";
    expect(resolveDark()).toBe(false);
    media(() => false);
    document.documentElement.dataset.theme = "dark";
    expect(resolveDark()).toBe(true);
  });

  it("yalnız oturumun ilk girişinde sahneyi açar", () => {
    const html = document.documentElement;
    new Function(INTRO_HOLD_SCRIPT)();
    expect(html.dataset.intro).toBe("hold");
    expect("introRun" in html.dataset).toBe(true);
    delete html.dataset.intro;
    delete html.dataset.introRun;
    new Function(INTRO_HOLD_SCRIPT)();
    expect(html.dataset.intro).toBeUndefined();
    expect("introRun" in html.dataset).toBe(false);
  });
});
