import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TopChartControls } from "./TopChartControls";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const TABS = [
  { key: "bakilan", label: "En çok ziyaret edilenler" },
  { key: "begenilen", label: "En çok beğenilenler" },
];
const categories = [{ value: "web", label: "Web" }];

describe("TopChartControls (T-200)", () => {
  it("sekmeler seçili kategoriyi taşır", () => {
    render(
      <TopChartControls charts={TABS} chart="bakilan" categories={categories} category="web" />,
    );
    const nav = within(screen.getByRole("navigation", { name: "Trendler" }));
    expect(nav.getByRole("link", { name: "En çok ziyaret edilenler" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(nav.getByRole("link", { name: "En çok beğenilenler" })).toHaveAttribute(
      "href",
      "/top?chart=begenilen&category=web",
    );
  });

  it("sekme verilmezse gezinme çizilmez", () => {
    render(<TopChartControls charts={[]} chart="yeni" categories={categories} />);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
