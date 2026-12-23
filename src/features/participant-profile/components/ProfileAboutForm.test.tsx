// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { SetProfileAboutAction } from "../types";
import { ProfileAboutForm } from "./ProfileAboutForm";

const EMPTY = { headline: null, bio: null };

describe("ProfileAboutForm (T-194 · AC-7.1.1-02)", () => {
  it("kayıtlı metinleri gösterir, yazdıkça sayar ve kaydeder", async () => {
    const action = vi.fn<SetProfileAboutAction>(async () => ({ success: true }));
    render(<ProfileAboutForm about={{ headline: "Animatör", bio: "Mer" }} action={action} />);
    expect(screen.getByLabelText("Kısa başlık")).toHaveValue("Animatör");

    await userEvent.type(screen.getByLabelText("Hakkında"), "haba");
    expect(screen.getByLabelText("Hakkında")).toHaveAccessibleDescription("7 / 300 karakter");

    await userEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByText("Tanıtımın kaydedildi.")).toBeInTheDocument();
    const form_data = action.mock.calls[0][1];
    expect(form_data.get("headline")).toBe("Animatör");
    expect(form_data.get("bio")).toBe("Merhaba");
  });

  it("hata olursa mesaj görünür, yazılan metin kaybolmaz", async () => {
    const action = vi.fn<SetProfileAboutAction>(async () => ({
      error: "Kaydedilemedi.",
      fieldErrors: { bio: "Çok uzun." },
    }));
    render(<ProfileAboutForm about={EMPTY} action={action} />);
    await userEvent.type(screen.getByLabelText("Hakkında"), "Merhaba");
    await userEvent.click(screen.getByRole("button", { name: "Kaydet" }));

    expect(await screen.findByText("Kaydedilemedi.")).toBeInTheDocument();
    expect(screen.getByLabelText("Hakkında")).toHaveAccessibleDescription("Çok uzun.");
    expect(screen.getByLabelText("Hakkında")).toHaveValue("Merhaba");
  });
});
