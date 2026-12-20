import { describe, expect, it } from "vitest";
import { MIN_DELTA, nextHidden, TOP_ZONE } from "./hide-on-scroll";

describe("Mobil üst çubuk kaydırmada gizlenir (geri bildirim 25)", () => {
  it("aşağı kaydırınca gizlenir, yukarı kaydırınca geri gelir", () => {
    expect(nextHidden(200, 260, false)).toBe(true);
    expect(nextHidden(260, 200, true)).toBe(false);
  });

  it("sayfanın en üstünde hep görünür", () => {
    expect(nextHidden(0, TOP_ZONE, true)).toBe(false);
    expect(nextHidden(10, 40, false)).toBe(false);
  });

  it("eşikten küçük kaydırma durumu değiştirmez", () => {
    expect(nextHidden(300, 300 + MIN_DELTA, false)).toBe(false);
    expect(nextHidden(300, 300 - MIN_DELTA, true)).toBe(true);
  });
});
