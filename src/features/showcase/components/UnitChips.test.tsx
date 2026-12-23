import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnitChips } from "./UnitChips";

const usePathname = vi.fn(() => "/");
const useSearchParams = vi.fn(() => new URLSearchParams());

vi.mock("next/navigation", () => ({
  usePathname: () => usePathname(),
  useSearchParams: () => useSearchParams(),
}));

describe("UnitChips (T-145)", () => {
  afterEach(() => {
    document.cookie = "birim=; max-age=0; path=/";
  });

  it("Tümü + üç birim, seçimsizken Tümü seçili", () => {
    render(<UnitChips unit={null} />);
    const chips = screen.getAllByRole("link");
    expect(chips.map((c) => c.textContent)).toEqual(["Tümü", "Yazılım", "Yeni Medya", "Animasyon"]);
    expect(chips[0]).toHaveAttribute("aria-current", "true");
  });

  it("adresteki birim seçilir, bağlantı sayfada kalır ve kategoriyi atar", () => {
    usePathname.mockReturnValue("/categories");
    useSearchParams.mockReturnValue(new URLSearchParams("birim=yazilim&category=web"));
    render(<UnitChips unit={null} />);
    expect(screen.getByRole("link", { name: "Yazılım" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Animasyon" })).toHaveAttribute(
      "href",
      "/categories?birim=animasyon",
    );
  });
});
