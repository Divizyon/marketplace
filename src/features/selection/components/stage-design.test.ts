// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Sahnenin ölçülebilir kuralları (US-4.2.3): CSS dosyalarından okunur, tarayıcısız.
 * AC-02: yazı oranı ve kontrast. AC-03: taşma kuralları ve 1280×720 / 4:3 dikey bütçe.
 */

const read = (file: string) => readFileSync(path.resolve(import.meta.dirname, file), "utf8");
const STAGE = read("PresentationStage.module.css");
const QR = read("StageProductQr.module.css");
const GLOBALS = read("../../../app/globals.css");

/** `.sınıf { ... }` gövdesindeki bir özelliğin değeri. */
function rule(css: string, selector: string, property: string): string | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const body = css.match(new RegExp(`(^|\\n)${escaped}\\s*\\{([^}]*)\\}`))?.[2] ?? "";
  return body.match(new RegExp(`(^|[;\\s])${property}:\\s*([^;]+);`))?.[2].trim();
}

/** `calc(N * var(--stage-unit))` → N; birim ekran yüksekliği / 1080. */
function factor(token: string): number {
  const value = rule(STAGE, ".stage", token);
  const n = value?.match(/^calc\((\d+(?:\.\d+)?) \* var\(--stage-unit\)\)$/)?.[1];
  if (!n) throw new Error(`${token} beklenen biçimde değil: ${value}`);
  return Number(n);
}

const px = (token: string, height: number) => (factor(token) * height) / 1080;

describe("yazı ölçüsü (AC-4.2.3-02)", () => {
  it("birim ekran yüksekliğine bağlı: 1080'de 1px", () => {
    expect(rule(STAGE, ".stage", "--stage-unit")).toBe("calc(100vh / 1080)");
  });

  it.each([720, 768, 960, 1080, 1440, 2160])(
    "%ipx yükseklikte ürün adı 64/1080, özet 32/1080 oranında",
    (height) => {
      expect(px("--stage-title", height) / height).toBeCloseTo(64 / 1080, 6);
      expect(px("--stage-lead", height) / height).toBeCloseTo(32 / 1080, 6);
    },
  );

  it("1920×1080'de ürün adı en az 64, özet en az 32 piksel", () => {
    expect(px("--stage-title", 1080)).toBeGreaterThanOrEqual(64);
    expect(px("--stage-lead", 1080)).toBeGreaterThanOrEqual(32);
    expect(rule(STAGE, ".title", "font-size")).toBe("var(--stage-title)");
    expect(rule(STAGE, ".lead", "font-size")).toBe("var(--stage-lead)");
  });
});

/** WCAG 2.x göreli parlaklık ve kontrast. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** DESIGN.md token değerleri globals.css'ten: açık tema `:root`, koyu tema `[data-theme="dark"]`. */
function tokens(block_selector: string): Record<string, string> {
  const start = GLOBALS.indexOf(`${block_selector} {`);
  const body = GLOBALS.slice(start, GLOBALS.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--color-[a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
  );
}

const THEMES = { açık: tokens(":root"), koyu: tokens(':root[data-theme="dark"]') };

describe("kontrast (AC-4.2.3-02, WCAG AA ≥ 4.5:1)", () => {
  it("sahne renkleri tema tokenlarıdır; sahne sitenin açık ya da koyu temasıyla açılır", () => {
    expect(rule(STAGE, ".stage", "background")).toBe("var(--color-bg)");
    expect(rule(STAGE, ".stage", "color")).toBe("var(--color-text)");
    expect(STAGE).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  // Sahnedeki metin çiftleri: ad ve kapanış (metin/zemin), özet, ekip, ilerleme (ikincil/zemin),
  // olgunluk rozeti (ikincil/dolgu).
  const PAIRS = [
    ["--color-text", "--color-bg"],
    ["--color-text-muted", "--color-bg"],
    ["--color-text-muted", "--color-fill"],
  ] as const;

  for (const [theme, t] of Object.entries(THEMES)) {
    it.each(PAIRS)(`${theme} tema: %s / %s ≥ 4.5`, (fg, bg) => {
      expect(t[fg]).toBeDefined();
      expect(t[bg]).toBeDefined();
      expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("rozet ve ikincil metin sahnede bu tokenları kullanır", () => {
    expect(rule(STAGE, ".lead", "color")).toBe("var(--color-text-muted)");
    expect(rule(STAGE, ".maturity", "background")).toBe("var(--color-fill)");
    expect(rule(STAGE, ".maturity", "color")).toBe("var(--color-text-muted)");
  });
});

describe("taşma (AC-4.2.3-03, AC-4.2.3-04)", () => {
  it("ad iki, özet üç satırda kesilir ve kelime ortasından bölünebilir", () => {
    expect(rule(STAGE, ".title", "-webkit-line-clamp")).toBe("2");
    expect(rule(STAGE, ".lead", "-webkit-line-clamp")).toBe("3");
    for (const selector of [".title", ".lead"]) {
      expect(rule(STAGE, selector, "overflow")).toBe("hidden");
      expect(rule(STAGE, selector, "overflow-wrap")).toBe("anywhere");
    }
    expect(rule(QR, ".link", "overflow-wrap")).toBe("anywhere");
  });

  it("sahne ve sütunlar içeriği kırpar, ekran dışına taşırmaz", () => {
    expect(rule(STAGE, ".stage", "overflow")).toBe("hidden");
    expect(rule(STAGE, ".product", "min-height")).toBe("0");
    expect(rule(STAGE, ".text", "min-height")).toBe("0");
    expect(rule(STAGE, ".text", "overflow")).toBe("hidden");
  });

  it("kapak oranı bozulmadan sığar", () => {
    expect(rule(STAGE, ".cover", "object-fit")).toBe("contain");
    expect(rule(STAGE, ".cover", "max-height")).toBe("100%");
  });

  // Ürün slaytının metin sütunu, en kötü durumda (2 satır ad, 3 satır özet, ekip ve rozet, QR):
  // ekran yüksekliğine sığar. Oranlar CSS'ten okunur.
  it.each([
    [1280, 720],
    [1920, 1080],
    [1280, 960],
    [1024, 768],
  ])("%i×%i: metin sütunu dikeyde sığar", (_, height) => {
    const unit = height / 1080;
    const title = 2 * 1.1 * px("--stage-title", height);
    const meta = 1.4 * px("--stage-meta", height) + 8 * unit;
    const lead = 3 * 1.4 * px("--stage-lead", height);
    const qr = 0.28 * height + 8 + 1.5 * 18;
    const gaps = 3 * 24 * unit;
    const padding = 2 * px("--stage-pad", height);
    expect(rule(QR, ".code", "height")).toBe("28vh");
    expect(title + meta + lead + qr + gaps + padding).toBeLessThanOrEqual(height);
  });
});
