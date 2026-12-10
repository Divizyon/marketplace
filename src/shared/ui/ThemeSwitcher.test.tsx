import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { THEME_STORAGE_KEY } from "./theme";

afterEach(() => {
  delete document.documentElement.dataset.theme;
  localStorage.clear();
});

describe("ThemeSwitcher", () => {
  it("varsayılan Sistem seçilidir ve yalnızca seçili seçenek Tab sırasındadır", () => {
    render(<ThemeSwitcher />);
    expect(screen.getByRole("radiogroup", { name: "Tema" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Açık" })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveAttribute("tabindex", "-1");
  });

  it("tıklama temayı uygular ve saklar; Sistem saklanan seçimi siler", async () => {
    const user = userEvent.setup();
    render(<ThemeSwitcher />);
    await user.click(screen.getByRole("radio", { name: "Koyu" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveAttribute("aria-checked", "true");

    await user.click(screen.getByRole("radio", { name: "Sistem" }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("ok tuşları ve Home/End seçimi değiştirip odağı taşır, uçlarda başa döner", async () => {
    const user = userEvent.setup();
    render(<ThemeSwitcher />);
    await user.tab();
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Açık" })).toHaveFocus();
    expect(document.documentElement.dataset.theme).toBe("light");

    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveFocus();
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveFocus();
    expect(document.documentElement.dataset.theme).toBeUndefined();

    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{Home}");
    expect(screen.getByRole("radio", { name: "Sistem" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "Koyu" })).toHaveFocus();
  });

  it("aynı sayfadaki iki seçici aynı seçimi gösterir", async () => {
    const user = userEvent.setup();
    render(
      <>
        <ThemeSwitcher />
        <ThemeSwitcher />
      </>,
    );
    await user.click(screen.getAllByRole("radio", { name: "Açık" })[0]);
    await act(async () => {});
    for (const radio of screen.getAllByRole("radio", { name: "Açık" })) {
      expect(radio).toHaveAttribute("aria-checked", "true");
    }
  });
});
