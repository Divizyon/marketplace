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

describe("ProfileShareCardActions (T-116)", () => {
  it("has no Kart indir links", () => {
    render(<ProfileShareCardActions short_code="ABCD2345" />);
    expect(screen.getByRole("button", { name: "Kısa bağlantıyı kopyala" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByText(/Kart indir/)).not.toBeInTheDocument();
  });

  it("copies /p/<code> short link to clipboard", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    render(<ProfileShareCardActions short_code="abcd2345" />);

    await user.click(screen.getByRole("button", { name: "Kısa bağlantıyı kopyala" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/p/ABCD2345`);
    expect(screen.getByRole("status")).toHaveTextContent("Kısa bağlantı kopyalandı.");
  });

  it("renders nothing when short_code is null", () => {
    const { container } = render(<ProfileShareCardActions short_code={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
