import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopySupportEmail } from "./CopySupportEmail";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CopySupportEmail (AC-3.2.1-03)", () => {
  it("adresi mailto bağlantısı olarak gösterir", () => {
    render(<CopySupportEmail email="destek@ornek.com" />);
    expect(screen.getByRole("link", { name: "destek@ornek.com" })).toHaveAttribute(
      "href",
      "mailto:destek@ornek.com",
    );
  });

  it("tek tıkla adresi kopyalar ve bildirir", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    render(<CopySupportEmail email="destek@ornek.com" />);
    await user.click(screen.getByRole("button", { name: "destek@ornek.com adresini kopyala" }));

    expect(writeText).toHaveBeenCalledWith("destek@ornek.com");
    expect(screen.getByRole("status")).toHaveTextContent("E-posta adresi kopyalandı.");
  });

  it("pano kullanılamazsa hata mesajı gösterir", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("izin yok"));

    render(<CopySupportEmail email="destek@ornek.com" />);
    await user.click(screen.getByRole("button", { name: /kopyala/ }));

    expect(screen.getByRole("status")).toHaveTextContent("kopyalanamadı");
  });
});
