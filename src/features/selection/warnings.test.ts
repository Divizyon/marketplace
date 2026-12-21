import { describe, expect, it } from "vitest";
import { validateSelection } from "./schemas";
import { copyTitle } from "./types";
import {
  isPastEventDate,
  parseSkippedCount,
  skippedProductsText,
  todayInIstanbul,
} from "./warnings";

// 15 Ocak 2027, 22:30 UTC = 16 Ocak 2027, 01:30 İstanbul.
const NOW = new Date("2027-01-15T22:30:00Z");

describe("geçmiş tarih uyarısı (AC-4.1.1-03 · TS-F4.1-005)", () => {
  it("bugünü Europe/Istanbul saatine göre hesaplar", () => {
    expect(todayInIstanbul(NOW)).toBe("2027-01-16");
  });

  it("bugünden önceki tarih geçmiştir; bugün ve sonrası değildir", () => {
    expect(isPastEventDate("2027-01-15", NOW)).toBe(true);
    expect(isPastEventDate("2027-01-16", NOW)).toBe(false);
    expect(isPastEventDate("2027-02-01", NOW)).toBe(false);
  });

  it("geçersiz ya da boş tarih uyarı vermez", () => {
    expect(isPastEventDate("", NOW)).toBe(false);
    expect(isPastEventDate("2027-02-30", NOW)).toBe(false);
  });

  it("geçmiş tarih kaydı engellemez: doğrulama geçer", () => {
    expect(
      validateSelection({ title: "Geçmiş etkinlik", description: "", event_date: "2020-05-01" }).ok,
    ).toBe(true);
  });
});

describe("kopyalama metinleri (T-070)", () => {
  it("varsayılan başlık '<başlık> (Kopya)'; 100'ü aşarsa '(Kopya)' korunur ve geçerli kalır (AC-4.1.7-01)", () => {
    expect(copyTitle("  Demo Günü  ")).toBe("Demo Günü (Kopya)");
    const long = copyTitle("İ".repeat(100));
    expect([...long]).toHaveLength(100);
    expect(long.endsWith(" (Kopya)")).toBe(true);
    expect(validateSelection({ title: long, description: "", event_date: "2027-01-01" }).ok).toBe(
      true,
    );
  });

  it("kopyanın kopyasında Kopya eki atılır, kökten '(Kopya)' önerilir (T-170 · PO kararı 21 Ara)", () => {
    expect(copyTitle("Demo Günü (Kopya)")).toBe("Demo Günü (Kopya)");
    expect(copyTitle("Demo Günü (Kopya 3)")).toBe("Demo Günü (Kopya)");
    expect(copyTitle("Demo Günü (Kopyalar)")).toBe("Demo Günü (Kopyalar) (Kopya)");
    expect(copyTitle("(Kopya)")).toBe("(Kopya) (Kopya)");
  });

  it("alınmayan ürün metni önce ve sonra (AC-4.1.7-02)", () => {
    expect(skippedProductsText(2, false)).toBe("2 ürün yayında olmadığı için kopyalanmayacak.");
    expect(skippedProductsText(1, true)).toBe("1 ürün yayında olmadığı için kopyalanmadı.");
  });

  it("adresteki atlanan sayısı yalnız sayıysa okunur", () => {
    expect(parseSkippedCount("3")).toBe(3);
    expect(parseSkippedCount(undefined)).toBe(0);
    expect(parseSkippedCount("-1")).toBe(0);
    expect(parseSkippedCount("abc")).toBe(0);
    expect(parseSkippedCount("99999")).toBe(0);
  });
});
