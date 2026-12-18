import { Blocks, Bot, CircleEllipsis, Globe, Smartphone, Store, Wrench } from "lucide-react";
import { describe, expect, it } from "vitest";
import { categoryIcon } from "./CategoryGlyph";

describe("categoryIcon", () => {
  it("vitrindeki kategorilere ikon verir", () => {
    expect(
      ["Web", "Mobil", "Yapay zekâ", "Blockchain", "Araç/Kütüphane", "Diğer"].map(categoryIcon),
    ).toEqual([Globe, Smartphone, Bot, Blocks, Wrench, CircleEllipsis]);
  });

  it("anahtar kelimenin başıyla eşleşir, ortasıyla değil", () => {
    expect(categoryIcon("Mobil uygulama")).toBe(Smartphone);
    expect(categoryIcon("Otomobil")).toBeNull();
    expect(categoryIcon("E-ticaret")).toBe(Store);
  });

  it("eşleşmeyen kategori için ikon yoktur (baş harf çizilir)", () => {
    expect(categoryIcon("Deneme")).toBeNull();
  });
});
