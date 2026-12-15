// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProfileSection } from "../schemas";
import type { SetProfileSectionAction } from "../types";
import { PENDING_SECTION_HELP, ProfileSectionsForm } from "./ProfileSectionsForm";

afterEach(cleanup);

// Tablo varsayılanları: bütün bölümler "Göster" (AC-7.2.2-01).
const ALL_VISIBLE: Record<ProfileSection, boolean> = {
  show_photo: true,
  show_periods: true,
  show_badges: true,
  show_collaborators: true,
  show_timeline: true,
};

function group(name: string) {
  return screen.getByRole("radiogroup", { name });
}

describe("ProfileSectionsForm (T-110)", () => {
  it("beş bölüm için ayrı Göster/Gizle seçeneği vardır, varsayılan Göster (AC-7.2.2-01)", () => {
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={vi.fn()} />);

    for (const name of [
      "Fotoğraf",
      "Dönemler",
      "Yetkinlik rozetleri",
      "Birlikte çalıştıkları",
      "Zaman çizelgesi",
    ]) {
      const g = group(name);
      expect(within(g).getByRole("radio", { name: "Göster" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      expect(within(g).getByRole("radio", { name: "Gizle" })).toHaveAttribute(
        "aria-checked",
        "false",
      );
    }
  });

  it("verisi olmayan bölümlerde yardım metni gösterilir", () => {
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={vi.fn()} />);

    expect(group("Dönemler")).toHaveAccessibleDescription(PENDING_SECTION_HELP);
    expect(group("Zaman çizelgesi")).toHaveAccessibleDescription(PENDING_SECTION_HELP);
    expect(group("Fotoğraf")).not.toHaveAccessibleDescription(PENDING_SECTION_HELP);
  });

  it("Gizle seçilince yalnız o bölüm anında kaydedilir (AC-7.2.2-04)", async () => {
    const action = vi.fn<SetProfileSectionAction>(async () => ({
      success: true,
      section: "show_badges",
      visible: false,
    }));
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={action} />);

    await userEvent.click(
      within(group("Yetkinlik rozetleri")).getByRole("radio", { name: "Gizle" }),
    );

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const form_data = action.mock.calls[0][1];
    expect(form_data.get("section")).toBe("show_badges");
    expect(form_data.get("visible")).toBe("false");
    expect(
      await screen.findByText("Kaydedildi: Yetkinlik rozetleri bölümü gizlenir."),
    ).toBeInTheDocument();
  });

  it("seçili seçeneğe tekrar basmak kayıt göndermez", async () => {
    const action = vi.fn<SetProfileSectionAction>();
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={action} />);

    await userEvent.click(within(group("Fotoğraf")).getByRole("radio", { name: "Göster" }));

    expect(action).not.toHaveBeenCalled();
  });

  it("ok tuşu seçimi değiştirip kaydeder", async () => {
    const action = vi.fn<SetProfileSectionAction>(async () => ({
      success: true,
      section: "show_photo",
      visible: false,
    }));
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={action} />);

    within(group("Fotoğraf")).getByRole("radio", { name: "Göster" }).focus();
    await userEvent.keyboard("{ArrowRight}");

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action.mock.calls[0][1].get("section")).toBe("show_photo");
    expect(action.mock.calls[0][1].get("visible")).toBe("false");
  });

  it("hata olursa mesaj gösterilir ve seçim sunucudaki değere döner", async () => {
    const action = vi.fn<SetProfileSectionAction>(async () => ({
      error: "Bölüm ayarı kaydedilemedi. Birazdan tekrar dene.",
      section: "show_timeline",
      visible: false,
    }));
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={action} />);

    await userEvent.click(within(group("Zaman çizelgesi")).getByRole("radio", { name: "Gizle" }));

    expect(
      await screen.findByText("Bölüm ayarı kaydedilemedi. Birazdan tekrar dene."),
    ).toBeInTheDocument();
    expect(within(group("Zaman çizelgesi")).getByRole("radio", { name: "Göster" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("kayıt sürerken odak kaybolmaz, ikinci seçim gönderilmez", async () => {
    let resolve: (state: Awaited<ReturnType<SetProfileSectionAction>>) => void = () => {};
    const action = vi.fn<SetProfileSectionAction>(() => new Promise((r) => (resolve = r)));
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={action} />);

    const hide = within(group("Fotoğraf")).getByRole("radio", { name: "Gizle" });
    await userEvent.click(hide);
    await waitFor(() => expect(hide).toHaveAttribute("aria-disabled", "true"));
    expect(hide).not.toBeDisabled();
    expect(hide).toHaveFocus();

    await userEvent.click(
      within(group("Yetkinlik rozetleri")).getByRole("radio", { name: "Gizle" }),
    );
    await userEvent.keyboard("{ArrowLeft}");
    expect(action).toHaveBeenCalledTimes(1);

    resolve({ success: true, section: "show_photo", visible: false });
    await waitFor(() => expect(hide).toHaveAttribute("aria-disabled", "false"));
  });
});
