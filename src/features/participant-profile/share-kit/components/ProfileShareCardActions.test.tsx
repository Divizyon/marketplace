// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileShareCardActions } from "./ProfileShareCardActions";

const USER_ID = "00000000-0000-4000-8000-000000000001";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ProfileShareCardActions (T-116)", () => {
  it("renders 1080x1080 and 1200x630 PNG download links", () => {
    render(<ProfileShareCardActions user_id={USER_ID} short_code="ABCD2345" />);

    const square = screen.getByRole("link", { name: "Kart indir (1080×1080)" });
    expect(square).toHaveAttribute("href", `/participants/${USER_ID}/card?size=square`);
    expect(square).toHaveAttribute("download", "profil-karti-1080x1080.png");

    const landscape = screen.getByRole("link", { name: "Kart indir (1200×630)" });
    expect(landscape).toHaveAttribute("href", `/participants/${USER_ID}/card?size=landscape`);
    expect(landscape).toHaveAttribute("download", "profil-karti-1200x630.png");
  });

  it("copies /p/<code> short link to clipboard", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    render(<ProfileShareCardActions user_id={USER_ID} short_code="abcd2345" />);

    await user.click(screen.getByRole("button", { name: "Kısa bağlantıyı kopyala" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/p/ABCD2345`);
    expect(screen.getByRole("status")).toHaveTextContent("Kısa bağlantı kopyalandı.");
  });

  it("hides copy short link button when short_code is absent", () => {
    render(<ProfileShareCardActions user_id={USER_ID} short_code={null} />);
    expect(screen.queryByRole("button", { name: "Kısa bağlantıyı kopyala" })).not.toBeInTheDocument();
  });
});
