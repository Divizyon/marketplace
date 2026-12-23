import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CategoryDirectory } from "./CategoryDirectory";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const CATEGORIES = [
  { value: "web", label: "Web", count: 2, unit: "yazilim" },
  { value: "other", label: "Diğer", count: 0, unit: "yazilim" },
  { value: "video", label: "Video", count: 1, unit: "yeni_medya" },
  { value: "new_media_other", label: "Diğer", count: 0, unit: "yeni_medya" },
  { value: "animation_2d", label: "Robotik", count: 0, unit: "animasyon" },
];

describe("CategoryDirectory (T-145)", () => {
  it("her birim ayrı sekmedir; yalnız açılış biriminin kartları görünür", () => {
    render(<CategoryDirectory categories={CATEGORIES} unit="yeni_medya" />);

    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Yeni Medya",
    ]);
    const media = screen.getByRole("region", { name: "Yeni Medya" });
    expect(
      within(media)
        .getAllByRole("link")
        .map((l) => l.getAttribute("href")),
    ).toEqual([
      "/?birim=tumu&category=video#urunler",
      "/?birim=tumu&category=new_media_other#urunler",
    ]);
    expect(screen.getByText("Web")).not.toBeVisible();
  });

  it("başka birim seçiliyken de kart kendi kategorisini açar: bağlantı birimi Tümü'ye alır", () => {
    render(<CategoryDirectory categories={CATEGORIES} unit="yeni_medya" />);
    expect(screen.getByText("Web").closest("a")).toHaveAttribute(
      "href",
      "/?birim=tumu&category=web#urunler",
    );
  });

  it("kategorisi olmayan birimin sekmesi çizilmez", () => {
    render(<CategoryDirectory categories={CATEGORIES.slice(0, 4)} unit="animasyon" />);
    const bar = screen.getByRole("navigation", { name: "Birimler" });
    expect(
      within(bar)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Yazılım", "Yeni Medya"]);
    expect(screen.getByText("Web")).toBeVisible();
  });

  it("üç Diğer de aynı görseli kullanır, görselsiz yeni kategori yedek karta düşer", () => {
    const { container } = render(<CategoryDirectory categories={CATEGORIES} unit="animasyon" />);
    const others = screen.getAllByText("Diğer");
    expect(others).toHaveLength(2);
    expect(screen.getByText("Robotik")).toBeVisible();
    expect(container.querySelectorAll("img").length).toBeGreaterThan(0);
  });

  it("her kartın altında kategori adı ve ürün sayısı yazar; ad bir kez geçer (T-184)", () => {
    render(<CategoryDirectory categories={CATEGORIES.map((c) => ({ ...c, unit: null }))} />);
    const web = screen.getByRole("link", { name: "Web 2 ürün" });
    expect(within(web).getAllByText("Web")).toHaveLength(1);
    expect(within(web).getByText("Web")).not.toHaveClass("visually_hidden");
    expect(within(web).getByText("2 ürün")).toBeVisible();
    expect(screen.getByRole("link", { name: "Robotik 0 ürün" })).toBeVisible();
  });

  it("yalnız web kartı çerçevelidir ve çerçeve bütün kartı sarar (T-184)", () => {
    render(
      <CategoryDirectory
        categories={[...CATEGORIES, { value: "mobile", label: "Mobil", count: 3, unit: "yazilim" }]}
      />,
    );
    const cards = screen.getByRole("region", { name: "Yazılım" });
    const framed = within(cards)
      .getAllByRole("link")
      .filter((a) => a.matches("[data-framed]"));
    expect(framed.map((a) => a.textContent)).toEqual(["Web 2 ürün"]);
  });

  it("birimsiz sözlükte (migration öncesi) sekmesiz tek liste kalır", () => {
    render(<CategoryDirectory categories={CATEGORIES.map((c) => ({ ...c, unit: null }))} />);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });

  it("T-166 yeni kategorileri kendi görselleriyle eşleşir, Hareketli grafik görselini korur", () => {
    const { container } = render(
      <CategoryDirectory
        categories={[
          {
            value: "new_media_graphic_design",
            label: "Grafik Tasarım",
            count: 0,
            unit: "yeni_medya",
          },
          {
            value: "animation_character_illustration",
            label: "Karakter Tasarımı ve İllüstrasyon",
            count: 0,
            unit: "animasyon",
          },
          { value: "animation_preproduction", label: "Ön Yapım", count: 0, unit: "animasyon" },
          {
            value: "animation_modeling_rigging",
            label: "Modelleme ve Rigging",
            count: 0,
            unit: "animasyon",
          },
          { value: "motion_graphics", label: "Hareketli grafik", count: 0, unit: "animasyon" },
        ]}
      />,
    );

    const srcs = Array.from(container.querySelectorAll("img")).map((img) =>
      img.getAttribute("src"),
    );
    expect(srcs).toEqual([
      "/categories/grafik.jpg",
      "/categories/karakter.jpg",
      "/categories/onyapim.jpg",
      "/categories/modelleme.jpg",
      "/categories/hareketli.jpg",
    ]);
  });

  it("Diğer görseli birime göre seçilir", () => {
    const { container } = render(<CategoryDirectory categories={CATEGORIES} />);
    const srcs = Array.from(container.querySelectorAll("img")).map((img) =>
      img.getAttribute("src"),
    );
    expect(srcs).toContain("/categories/diger.jpg");
    expect(srcs).toContain("/categories/diger-yeni-medya.jpg");

    const anim = render(
      <CategoryDirectory
        categories={[{ value: "animation_other", label: "Diğer", count: 0, unit: "animasyon" }]}
      />,
    );
    expect(anim.container.querySelector("img")?.getAttribute("src")).toBe(
      "/categories/diger-animasyon.jpg",
    );
  });
});
