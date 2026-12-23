// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileShareCardActions } from "./ProfileShareCardActions";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const USER_ID = "00000000-0000-4000-8000-000000000001";

describe("ProfileShareCardActions (T-116, T-194)", () => {
  it("profil sahibine kısa bağlantıyı kopyalar", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    render(<ProfileShareCardActions user_id={USER_ID} short_code="abcd2345" />);

    await user.click(screen.getByRole("button", { name: "Paylaş" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/p/ABCD2345`);
    expect(screen.getByRole("status")).toHaveTextContent("Kısa bağlantı kopyalandı.");
  });

  it("kısa kod yoksa (ziyaretçi) profil adresini kopyalar", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    render(<ProfileShareCardActions user_id={USER_ID} />);

    await user.click(screen.getByRole("button", { name: "Paylaş" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/participants/${USER_ID}`);
  });

  it("kopyalanamazsa ne yapılacağını söyler", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("izin yok"));
    render(<ProfileShareCardActions user_id={USER_ID} />);

    await user.click(screen.getByRole("button", { name: "Paylaş" }));
    expect(screen.getByRole("status")).toHaveTextContent("Bağlantı kopyalanamadı.");
  });
});
