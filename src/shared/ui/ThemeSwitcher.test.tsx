import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeCycle, ThemeSwitcher } from "./ThemeSwitcher";
import { THEME_STORAGE_KEY } from "./theme";
import { buildSplashKeyframes } from "./theme-splash";

const origStartViewTransition = Object.getOwnPropertyDescriptor(document, "startViewTransition");
const origMatchMedia = window.matchMedia;
const origAnimate = Element.prototype.animate;

function mockStartViewTransition(impl: (cb: () => void) => unknown) {
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    writable: true,
    value: vi.fn(impl),
  });
}

afterEach(() => {
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.themeTransition;
  localStorage.clear();
  if (origStartViewTransition) {
    Object.defineProperty(document, "startViewTransition", origStartViewTransition);
  } else {
    Reflect.deleteProperty(document, "startViewTransition");
  }
  window.matchMedia = origMatchMedia;
  Element.prototype.animate = origAnimate;
  vi.restoreAllMocks();
});

describe("ThemeSwitcher", () => {
  it("varsayılan Sistem seçilidir ve yalnızca seçili seçenek Tab sırasındadır", () => {
    render(<ThemeSwitcher />);
    expect(screen.getByRole("radiogroup", { name: "Tema" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Açık" })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveAttribute("tabindex", "-1");
  });

  it("tıklama temayı uygular ve saklar; Sistem saklanan seçimi siler", async () => {
    const user = userEvent.setup();
    render(<ThemeSwitcher />);
    await user.click(screen.getByRole("radio", { name: "Koyu" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveAttribute("aria-checked", "true");

    await user.click(screen.getByRole("radio", { name: "Sistem" }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("ok tuşları ve Home/End seçimi değiştirip odağı taşır, uçlarda başa döner", async () => {
    const user = userEvent.setup();
    render(<ThemeSwitcher />);
    await user.tab();
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Açık" })).toHaveFocus();
    expect(document.documentElement.dataset.theme).toBe("light");

    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveFocus();
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveFocus();
    expect(document.documentElement.dataset.theme).toBeUndefined();

    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{Home}");
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveFocus();
  });

  it("aynı sayfadaki iki seçici aynı seçimi gösterir", async () => {
    const user = userEvent.setup();
    render(
      <>
        <ThemeSwitcher />
        <ThemeSwitcher />
      </>,
    );
    await user.click(screen.getAllByRole("radio", { name: "Açık" })[0]);
    await act(async () => {});
    for (const radio of screen.getAllByRole("radio", { name: "Açık" })) {
      expect(radio).toHaveAttribute("aria-checked", "true");
    }
  });
});

describe("ThemeCycle", () => {
  it("Açık → Koyu → Sistem sırasıyla geçer ve seçimi saklar", async () => {
    const user = userEvent.setup();
    render(<ThemeCycle />);
    const button = () => screen.getByRole("button", { name: /^Tema:/ });
    expect(button()).toHaveAccessibleName("Tema: Sistem. Açık temaya geç");
    await user.click(button());
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    await user.click(button());
    expect(document.documentElement.dataset.theme).toBe("dark");
    await user.click(button());
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(button()).toHaveAccessibleName("Tema: Sistem. Açık temaya geç");
  });

  it("görünen tema değiştiğinde dalga geçişini oynatır, aynı temada anında geçer ve temizler", async () => {
    const user = userEvent.setup();
    const animateCalls: KeyframeAnimationOptions[] = [];
    const vtHandles: { finish: () => void; skip: ReturnType<typeof vi.fn> }[] = [];

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    Element.prototype.animate = vi.fn().mockImplementation((_frames: unknown, opts?: KeyframeAnimationOptions) => {
      if (opts) animateCalls.push(opts);
      return { cancel: vi.fn() } as unknown as Animation;
    });

    mockStartViewTransition((cb) => {
      cb();
      let finish!: () => void;
      const finished = new Promise<void>((res) => {
        finish = res;
      });
      const skip = vi.fn(() => finish());
      vtHandles.push({ finish, skip });
      return { ready: Promise.resolve(), finished, skipTransition: skip };
    });

    render(<ThemeCycle />);
    const button = () => screen.getByRole("button", { name: /^Tema:/ });

    // Sistem (açık) → Açık: görünen tema değişmedi, dalga açılmamalı.
    await user.click(button());
    expect(vtHandles).toHaveLength(0);
    expect(document.documentElement.dataset.theme).toBe("light");

    // Açık → Koyu: dalga geçişi başlamalı.
    await user.click(button());
    await act(async () => {});
    expect(vtHandles).toHaveLength(1);
    expect(document.documentElement.dataset.themeTransition).toBe("1");
    expect(animateCalls.some((o) => o.pseudoElement === "::view-transition-new(root)")).toBe(true);

    // Geçiş bitmeden hızlı yeni tıklama: önceki geçişi güvenle kesip yenisini başlatır.
    await user.click(button());
    await act(async () => {});
    expect(vtHandles[0].skip).toHaveBeenCalledTimes(1);
    expect(vtHandles).toHaveLength(2);

    // Son geçiş tamamlanınca geçiş özniteliği temizlenir.
    await act(async () => {
      vtHandles[1].finish();
    });
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
  });

  it("azaltılmış harekette dalga clip-path animasyonu çalıştırmaz", async () => {
    const user = userEvent.setup();
    const animateSpy = vi.fn().mockReturnValue({ cancel: vi.fn() });
    Element.prototype.animate = animateSpy;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    mockStartViewTransition((cb) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve(), skipTransition: vi.fn() };
    });

    document.documentElement.dataset.theme = "light";
    render(<ThemeCycle />);
    await user.click(screen.getByRole("button", { name: /^Tema:/ }));
    await act(async () => {});

    const splashCalls = animateSpy.mock.calls.filter(
      ([, opts]) => opts && (opts as KeyframeAnimationOptions).pseudoElement === "::view-transition-new(root)",
    );
    expect(splashCalls).toHaveLength(0);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});

describe("buildSplashKeyframes", () => {
  it("tüm karelerde eşit köşe sayısına sahip kapalı çokgen üretir ve son karede tüm ekranı kapsar", () => {
    const frames = buildSplashKeyframes(1440, 900, 38, 862);
    expect(frames.length).toBeGreaterThanOrEqual(12);
    expect(frames[0].offset).toBe(0);
    expect(frames[frames.length - 1].offset).toBe(1);

    const vertexCounts = frames.map((f) => String(f.clipPath).split(",").length);
    expect(new Set(vertexCounts).size).toBe(1);
    expect(vertexCounts[0]).toBe(80);

    // Son karede ön kenar uzak köşeleri aşmış, referans çizgisi sol-alt köşeyi temizlemiş olmalı.
    const lastPts = String(frames[frames.length - 1].clipPath)
      .replace(/^polygon\(|\)$/g, "")
      .split(",")
      .map((pair) => pair.trim().split(/\s+/).map(Number.parseFloat));
    const maxX = Math.max(...lastPts.map(([x]) => x));
    const minY = Math.min(...lastPts.map(([, y]) => y));
    const minX = Math.min(...lastPts.map(([x]) => x));
    const maxY = Math.max(...lastPts.map(([, y]) => y));
    expect(maxX).toBeGreaterThan(1440);
    expect(minY).toBeLessThan(0);
    expect(minX).toBeLessThan(0);
    expect(maxY).toBeGreaterThan(900);
  });

  it("düğme merkezinden başlar, Faz A sonunda köşeyi boşluksuz doldurur ve Faz B sonunda referans yayına çekilir", () => {
    const parsePts = (clipPath: unknown): [number, number][] =>
      String(clipPath)
        .replace(/^polygon\(|\)$/g, "")
        .split(",")
        .map((pair) => {
          const [x, y] = pair.trim().split(/\s+/).map(Number.parseFloat);
          return [x, y];
        });

    const frames = buildSplashKeyframes(1440, 900, 38, 862);

    // t=0: tüm köşeler düğme merkezinde sıfır yarıçapta toplanır.
    const firstPts = parsePts(frames[0].clipPath);
    for (const [x, y] of firstPts) {
      expect(Math.hypot(x - 38, y - 862)).toBeLessThan(0.5);
    }

    // Faz A sonu (offset ≈ 0.14): arka cephe (son 40 nokta) ekran dışındaki sol-alt odak noktasındadır (köşe dolu).
    const phaseAFrame = frames.find((f) => Math.abs((f.offset ?? 0) - 0.14) < 0.015)!;
    const phaseAPts = parsePts(phaseAFrame.clipPath);
    const phaseATrail = phaseAPts.slice(40);
    expect(Math.max(...phaseATrail.map(([x]) => x))).toBeLessThan(0);
    expect(Math.min(...phaseATrail.map(([, y]) => y))).toBeGreaterThan(900);

    // Faz B sonu (offset ≈ 0.28): arka cephe referans yayına kadar büyümüş olur (sol-alt bölge eski renge döner).
    const phaseBFrame = frames.find((f) => Math.abs((f.offset ?? 0) - 0.28) < 0.015)!;
    const phaseBPts = parsePts(phaseBFrame.clipPath);
    const phaseBTrail = phaseBPts.slice(40);
    expect(Math.max(...phaseBTrail.map(([x]) => x))).toBeGreaterThan(220);
    expect(Math.min(...phaseBTrail.map(([, y]) => y))).toBeLessThan(790);
  });
});
