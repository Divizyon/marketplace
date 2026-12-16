// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProfileSection } from "../schemas";
import type { SetProfileSectionAction } from "../types";
import {
  PENDING_SECTION_HELP,
  ProfileSectionsForm,
  SAVING_TEXT,
  SECTIONS_LEGEND,
} from "./ProfileSectionsForm";

afterEach(cleanup);

// Tablo varsayılanları: bütün bölümler "Göster" (AC-7.2.2-01).
const ALL_VISIBLE: Record<ProfileSection, boolean> = {
  show_photo: true,
  show_periods: true,
  show_badges: true,
  show_collaborators: true,
  show_timeline: true,
};

const LABELS = [
  "Fotoğrafımı göster",
  "Dönemlerimi göster",
  "Yetkinlik rozetlerimi göster",
  "Birlikte çalıştıklarımı göster",
  "Zaman çizelgemi göster",
];

function checkbox(name: string) {
  return screen.getByRole("checkbox", { name });
}

describe("ProfileSectionsForm (T-110)", () => {
  it("beş bölüm ayrı onay kutusudur, bir fieldset'te toplanır ve varsayılan işaretlidir (AC-7.2.2-01)", () => {
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={vi.fn()} />);

    const group = screen.getByRole("group", { name: SECTIONS_LEGEND });
    for (const label of LABELS) {
      expect(within(group).getByRole("checkbox", { name: label })).toBeChecked();
    }
  });

  it("gizli bölümün kutusu boştur", () => {
    render(
      <ProfileSectionsForm sections={{ ...ALL_VISIBLE, show_badges: false }} action={vi.fn()} />,
    );

    expect(checkbox("Yetkinlik rozetlerimi göster")).not.toBeChecked();
    expect(checkbox("Fotoğrafımı göster")).toBeChecked();
  });

  it("verisi olmayan bölümlerde yardım metni kutuya bağlıdır", () => {
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={vi.fn()} />);

    expect(checkbox("Dönemlerimi göster")).toHaveAccessibleDescription(PENDING_SECTION_HELP);
    expect(checkbox("Zaman çizelgemi göster")).toHaveAccessibleDescription(PENDING_SECTION_HELP);
    expect(checkbox("Fotoğrafımı göster")).not.toHaveAccessibleDescription(PENDING_SECTION_HELP);
  });

  it("kutu boşaltılınca yalnız o bölüm anında 'gizle' olarak kaydedilir (AC-7.2.2-04)", async () => {
    const action = vi.fn<SetProfileSectionAction>(async () => ({
      success: true,
      section: "show_badges",
      visible: false,
    }));
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={action} />);

    await userEvent.click(checkbox("Yetkinlik rozetlerimi göster"));

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const form_data = action.mock.calls[0][1];
    expect(form_data.get("section")).toBe("show_badges");
    expect(form_data.get("visible")).toBe("false");
    expect(
      await screen.findByText("Kaydedildi: Yetkinlik rozetleri bölümü gizlenir."),
    ).toBeInTheDocument();
  });

  it("kutu işaretlenince 'göster' olarak kaydedilir", async () => {
    const action = vi.fn<SetProfileSectionAction>(async () => ({
      success: true,
      section: "show_photo",
      visible: true,
    }));
    render(
      <ProfileSectionsForm sections={{ ...ALL_VISIBLE, show_photo: false }} action={action} />,
    );

    await userEvent.click(checkbox("Fotoğrafımı göster"));

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action.mock.calls[0][1].get("visible")).toBe("true");
  });

  it("hata olursa mesaj gösterilir ve kutu sunucudaki değere döner", async () => {
    const action = vi.fn<SetProfileSectionAction>(async () => ({
      error: "Bölüm ayarı kaydedilemedi. Birazdan tekrar dene.",
      section: "show_timeline",
      visible: false,
    }));
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={action} />);

    await userEvent.click(checkbox("Zaman çizelgemi göster"));

    expect(
      await screen.findByText("Bölüm ayarı kaydedilemedi. Birazdan tekrar dene."),
    ).toBeInTheDocument();
    expect(checkbox("Zaman çizelgemi göster")).toBeChecked();
  });

  it("kayıt sürerken 'Kaydediliyor…' görünür, odak kaybolmaz, ikinci seçim gönderilmez", async () => {
    let resolve: (state: Awaited<ReturnType<SetProfileSectionAction>>) => void = () => {};
    const action = vi.fn<SetProfileSectionAction>(() => new Promise((r) => (resolve = r)));
    render(<ProfileSectionsForm sections={ALL_VISIBLE} action={action} />);

    const photo = checkbox("Fotoğrafımı göster");
    await userEvent.click(photo);
    await waitFor(() => expect(photo).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("status")).toHaveTextContent(SAVING_TEXT);
    expect(photo).not.toBeDisabled();
    expect(photo).toHaveFocus();
    expect(photo).not.toBeChecked();

    await userEvent.click(checkbox("Yetkinlik rozetlerimi göster"));
    expect(action).toHaveBeenCalledTimes(1);
    expect(checkbox("Yetkinlik rozetlerimi göster")).toBeChecked();

    resolve({ success: true, section: "show_photo", visible: false });
    await waitFor(() => expect(photo).toHaveAttribute("aria-disabled", "false"));
    expect(screen.getByRole("status")).toHaveTextContent("Kaydedildi: Fotoğraf bölümü gizlenir.");
  });
});
