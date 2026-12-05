import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LockedNotice } from "./LockedNotice";

describe("LockedNotice", () => {
  it("incelemede: ürünün incelemede olduğunu açıklar (AC-1.1.2-04)", () => {
    render(<LockedNotice mode="locked" />);
    expect(screen.getByRole("heading", { name: "Ürün incelemede" })).toBeInTheDocument();
    expect(screen.getByText(/kaydetme yapılamaz/)).toBeInTheDocument();
  });

  it("yayında: revizyon akışına yönlendiren mesaj", () => {
    render(<LockedNotice mode="redirect" />);
    expect(screen.getByText(/revizyon olarak/)).toBeInTheDocument();
  });

  it("arşivde: arşiv mesajı", () => {
    render(<LockedNotice mode="archived" />);
    expect(screen.getByRole("heading", { name: "Ürün arşivde" })).toBeInTheDocument();
  });
});
