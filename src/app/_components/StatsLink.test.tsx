import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StatsLink } from "./StatsLink";

const navigation = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

describe("StatsLink (T-209)", () => {
  beforeEach(() => {
    navigation.pathname = "/";
  });

  it("İstatistikler sayfasına gider, başka sayfada seçili değildir", () => {
    render(<StatsLink />);
    const link = screen.getByRole("link", { name: "İstatistikler" });
    expect(link).toHaveAttribute("href", "/stats");
    expect(link).not.toHaveAttribute("aria-current");
  });

  it("İstatistikler sayfasında seçili görünür", () => {
    navigation.pathname = "/stats";
    render(<StatsLink />);
    expect(screen.getByRole("link", { name: "İstatistikler" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
