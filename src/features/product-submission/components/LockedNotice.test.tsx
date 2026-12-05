import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LockedNotice } from "./LockedNotice";

describe("LockedNotice", () => {
  it("incelemede: ürünün incelemede olduğunu açıklar (AC-1.1.2-04)", () => {
    render(<LockedNotice mode="locked" />);
    expect(screen.getByRole("heading", { name: "Ürün incelemede" })).toBeInTheDocument();
    expect(screen.getByText(/kaydetme yapılamaz/)).toBeInTheDocument();
  });

  it("yayında: bağlantı güncellemesinin sonraki adımda geleceğini söyler", () => {
    render(<LockedNotice mode="revision" />);
    expect(screen.getByText(/bağlantıları henüz buradan güncellenemez/)).toBeInTheDocument();
    expect(screen.queryByText(/buradan düzenlenmez/)).not.toBeInTheDocument();
  });

  it("arşivde: arşiv mesajı", () => {
    render(<LockedNotice mode="archived" />);
    expect(screen.getByRole("heading", { name: "Ürün arşivde" })).toBeInTheDocument();
  });
});
