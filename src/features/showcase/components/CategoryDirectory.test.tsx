import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryDirectory } from "./CategoryDirectory";

const CATEGORIES = [
  { value: "web", label: "Web", count: 2, unit: "yazilim" },
  { value: "other", label: "Diğer", count: 0, unit: "yazilim" },
  { value: "video", label: "Video", count: 1, unit: "yeni_medya" },
  { value: "new_media_other", label: "Diğer", count: 0, unit: "yeni_medya" },
  { value: "animation_2d", label: "Robotik", count: 0, unit: "animasyon" },
];

describe("CategoryDirectory (T-145)", () => {
  it("Tümü'de kartlar birim başlıklarıyla gruplanır", () => {
    render(<CategoryDirectory categories={CATEGORIES} grouped />);

    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Yazılım",
      "Yeni Medya",
      "Animasyon",
    ]);
    const media = screen.getByRole("region", { name: "Yeni Medya" });
    expect(
      within(media)
        .getAllByRole("link")
        .map((l) => l.getAttribute("href")),
    ).toEqual(["/?category=video#urunler", "/?category=new_media_other#urunler"]);
  });

  it("birim seçiliyken başlıksız tek liste", () => {
    render(<CategoryDirectory categories={CATEGORIES.slice(0, 2)} />);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("üç Diğer de aynı görseli kullanır, ad her kartta görünür, görselsiz kategori yedek karta düşer", () => {
    const { container } = render(<CategoryDirectory categories={CATEGORIES} grouped />);
    const others = screen.getAllByText("Diğer");
    expect(others).toHaveLength(2);
    others.forEach((name) => expect(name).not.toHaveClass("visually_hidden"));
    // Ad her kartta görünür: görselli kart da, görselsiz yedek kart da.
    expect(screen.getByText("Robotik")).not.toHaveClass("visually_hidden");
    expect(container.querySelectorAll("img").length).toBeGreaterThan(0);
  });

  it("birimsiz sözlükte (migration öncesi) başlıksız tek liste kalır", () => {
    render(
      <CategoryDirectory categories={CATEGORIES.map((c) => ({ ...c, unit: null }))} grouped />,
    );
    expect(screen.queryByRole("heading")).toBeNull();
  });
});
