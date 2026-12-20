import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SIDEBAR_COOKIE, SIDEBAR_STORAGE_KEY } from "@/shared/ui/sidebar";
import { SidebarToggle } from "./SidebarToggle";

describe("SidebarToggle (T-158)", () => {
  beforeEach(() => {
    delete document.documentElement.dataset.sidebar;
    document.cookie = `${SIDEBAR_COOKIE}=; max-age=0; path=/`;
    localStorage.removeItem(SIDEBAR_STORAGE_KEY);
  });

  afterEach(() => {
    delete document.documentElement.dataset.sidebar;
    document.cookie = `${SIDEBAR_COOKIE}=; max-age=0; path=/`;
    localStorage.removeItem(SIDEBAR_STORAGE_KEY);
  });

  it("düğme aria-expanded değerini, data-sidebar özniteliğini ve çerezi değiştirir", () => {
    render(<SidebarToggle />);

    const button = screen.getByRole("button", { name: "Kenar çubuğunu daralt" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", "app-sidebar-nav");

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveAttribute("aria-label", "Kenar çubuğunu genişlet");
    expect(document.documentElement.dataset.sidebar).toBe("collapsed");
    expect(document.cookie).toContain(`${SIDEBAR_COOKIE}=1`);

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-label", "Kenar çubuğunu daralt");
    expect(document.documentElement.dataset.sidebar).toBeUndefined();
    expect(document.cookie).toContain(`${SIDEBAR_COOKIE}=0`);
  });

  it("ilk çizimde html[data-sidebar='collapsed'] varsa kapalı başlar", () => {
    document.documentElement.dataset.sidebar = "collapsed";
    render(<SidebarToggle />);

    const button = screen.getByRole("button", { name: "Kenar çubuğunu genişlet" });
    expect(button).toHaveAttribute("aria-expanded", "false");
  });
});
