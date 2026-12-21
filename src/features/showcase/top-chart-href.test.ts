import { describe, expect, it } from "vitest";
import { chartHref } from "./top-chart-href";

describe("chartHref", () => {
  it("listeyi ve kategoriyi adrese yazar", () => {
    expect(chartHref("yeni", "web")).toBe("/top?chart=yeni&category=web");
  });

  it("Koleksiyonların gözdesi, En çok beğenilenler sayfasındaki bölüme gider (T-168)", () => {
    expect(chartHref("secilen")).toBe("/top?chart=begenilen#koleksiyonlarin-gozdesi");
    expect(chartHref("secilen", "web")).toBe(
      "/top?chart=begenilen&category=web#koleksiyonlarin-gozdesi",
    );
  });
});
