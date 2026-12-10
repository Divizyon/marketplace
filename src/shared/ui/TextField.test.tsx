import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TextField } from "./TextField";

describe("TextField", () => {
  it("zorunlu alanın erişilebilir adı yıldız içermez, zorunluluğu required bildirir", () => {
    render(<TextField label="E-posta" name="email" required />);
    const input = screen.getByRole("textbox", { name: "E-posta" });
    expect(input).toBeRequired();
    expect(screen.getByText("*")).toHaveAttribute("aria-hidden", "true");
  });
});
