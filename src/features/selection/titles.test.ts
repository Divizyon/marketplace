import { describe, expect, it } from "vitest";
import { comparableTitle, hasSameTitle, suggestFreeTitle, titleRoot } from "./titles";

describe("aynı başlık (T-170 · AC-4.1.1-03, PO kararı 21 Ara)", () => {
  const existing = ["Demo Günü", "İstanbul buluşması"];

  it("büyük/küçük harf ve baş/son ve fazladan boşluk fark sayılmaz", () => {
    expect(hasSameTitle("  demo   günü ", existing)).toBe(true);
    expect(hasSameTitle("DEMO GÜNÜ", existing)).toBe(true);
  });

  it("Türkçe İ/i ve I/ı farkı yok sayılır (veritabanındaki search_normalize gibi)", () => {
    expect(hasSameTitle("istanbul buluşması", existing)).toBe(true);
    expect(hasSameTitle("ISTANBUL BULUŞMASI", existing)).toBe(true);
    expect(hasSameTitle("ıstanbul buluşması", existing)).toBe(true);
    expect(comparableTitle("İstanbul")).toBe(comparableTitle("ISTANBUL"));
  });

  it("farklı ya da boş başlık aynı sayılmaz", () => {
    expect(hasSameTitle("Demo Günü 2", existing)).toBe(false);
    expect(hasSameTitle("  ", existing)).toBe(false);
  });
});

describe("geri getirmede önerilen ad (T-170 · PO kararı 21 Ara)", () => {
  it("kök başlığa etkin başlıklarda olmayan ilk '(N)' eklenir", () => {
    expect(suggestFreeTitle("Demo Günü", ["Demo Günü"])).toBe("Demo Günü (2)");
    expect(suggestFreeTitle("Demo Günü", ["Demo Günü", "DEMO GÜNÜ (2)"])).toBe("Demo Günü (3)");
    expect(suggestFreeTitle("Demo Günü (2)", ["Demo Günü (2)"])).toBe("Demo Günü (3)");
  });

  it("sondaki '(N)' kökten atılır; kök çok kısalırsa başlık olduğu gibi kalır", () => {
    expect(titleRoot("Demo Günü (12)")).toBe("Demo Günü");
    expect(titleRoot("(2)")).toBe("(2)");
  });

  it("uzun başlıkta kök kısaltılır, önerilen ad 100 karakteri aşmaz", () => {
    const suggested = suggestFreeTitle("İ".repeat(100), []);
    expect([...suggested]).toHaveLength(100);
    expect(suggested.endsWith(" (2)")).toBe(true);
  });
});
