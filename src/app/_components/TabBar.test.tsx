import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TabBar } from "./TabBar";

let query = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/top",
  useSearchParams: () => new URLSearchParams(query),
}));

describe("TabBar · Trendler (T-200)", () => {
  it.each([
    ["", "Trendler"],
    ["chart=begenilen", "Trendler"],
    ["chart=yeni", "Vitrin"],
    ["chart=guncel", "Vitrin"],
  ])("/top?%s açıkken %s seçilidir", (value, label) => {
    query = value;
    render(<TabBar account={null} />);
    const current = screen.getAllByRole("link").filter((l) => l.hasAttribute("aria-current"));
    expect(current.map((link) => link.textContent)).toEqual([label]);
    expect(screen.getByRole("link", { name: "Trendler" })).toHaveAttribute("href", "/top");
  });
});
