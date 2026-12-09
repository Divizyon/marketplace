import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopyLinkButton } from "./CopyLinkButton";

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("CopyLinkButton", () => {
  it("ürün adresini sorgu parametreleri olmadan kopyalar ve bildirir", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    window.history.replaceState(null, "", "/showcase/ornek-urun?ref=paylasim");

    render(<CopyLinkButton />);
    await user.click(screen.getByRole("button", { name: "Bağlantıyı Kopyala" }));

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/showcase/ornek-urun`);
    expect(screen.getByRole("status")).toHaveTextContent("Bağlantı kopyalandı.");
  });

  it("pano kullanılamazsa hata mesajı gösterir", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("izin yok"));

    render(<CopyLinkButton />);
    await user.click(screen.getByRole("button", { name: "Bağlantıyı Kopyala" }));

    expect(screen.getByRole("status")).toHaveTextContent("Bağlantı kopyalanamadı.");
  });
});
