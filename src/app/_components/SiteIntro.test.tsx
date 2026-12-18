import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveDark } from "./site-intro";
import { SiteIntro } from "./SiteIntro";

const media = (matches: (q: string) => boolean) =>
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: matches(q) }) as MediaQueryList);

afterEach(() => {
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
});
