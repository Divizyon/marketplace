import {
  Bot,
  Box,
  Camera,
  CircleEllipsis,
  Gamepad2,
  Globe,
  Images,
  Music,
  Newspaper,
  PenTool,
  Rotate3d,
  Smartphone,
  Store,
  Users,
  Video,
  WandSparkles,
  Wrench,
} from "lucide-react";
import { describe, expect, it } from "vitest";
import { categoryIcon } from "./CategoryGlyph";

describe("categoryIcon", () => {
  it("vitrindeki kategorilere ikon verir", () => {
    expect(
      ["Web", "Mobil", "Yapay zekâ", "Araç/Kütüphane", "Diğer"].map(categoryIcon),
    ).toEqual([Globe, Smartphone, Bot, Wrench, CircleEllipsis]);
  });

  it("kaldırılan Blockchain kategorisi eski kayıtta ikonsuz, güvenli varsayılana düşer", () => {
    expect(categoryIcon("Blockchain")).toBeNull();
  });

  it("anahtar kelimenin başıyla eşleşir, ortasıyla değil", () => {
    expect(categoryIcon("Mobil uygulama")).toBe(Smartphone);
    expect(categoryIcon("Otomobil")).toBeNull();
    expect(categoryIcon("E-ticaret")).toBe(Store);
  });

  it("birim kategorilerine ikon verir (T-145)", () => {
    expect(
      [
        "Oyun",
        "Video",
        "Ses ve podcast",
        "Sosyal medya",
        "Fotoğraf",
        "Dijital yayın",
        "2D animasyon",
        "3D animasyon",
        "Hareketli grafik",
        "Stop motion",
        "İnteraktif / AR",
      ].map(categoryIcon),
    ).toEqual([
      Gamepad2,
      Video,
      Music,
      Users,
      Camera,
      Newspaper,
      PenTool,
      Box,
      WandSparkles,
      Images,
      Rotate3d,
    ]);
  });

  it("üç Diğer de aynı ikonu alır", () => {
    expect(categoryIcon("Diğer")).toBe(CircleEllipsis);
  });

  it("eşleşmeyen kategori için ikon yoktur (baş harf çizilir)", () => {
    expect(categoryIcon("Deneme")).toBeNull();
  });
});
