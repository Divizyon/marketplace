import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RetryButton } from "./RetryButton";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

describe("RetryButton", () => {
  it("tıklanınca sayfayı yenilemeden router.refresh çağırır", async () => {
    render(<RetryButton />);
    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
