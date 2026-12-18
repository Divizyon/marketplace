// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DEFAULT_PROFILE_SETTINGS } from "../preview";
import type { ProfileVisibilityData, SetProfileVisibilityAction } from "../types";
import {
  ProfileVisibilityForm,
  SHARE_PREVIEW_NOTE,
  VISIBILITY_NOTICE,
} from "./ProfileVisibilityForm";

// jsdom <dialog>.showModal/close desteklemez; yalnızca `open` özniteliğini taklit eder.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

// Sentetik veri.
function data(is_public = false): ProfileVisibilityData {
  return {
    is_public,
    preview: {
      profile: {
        user_id: "00000000-0000-4000-8000-000000000001",
        name: "Deneme",
        surname: "Katılımcı",
        avatar_url: null,
        headline: "Ön yüz geliştirici",
        bio: null,
        show_periods: DEFAULT_PROFILE_SETTINGS.show_periods,
        show_badges: DEFAULT_PROFILE_SETTINGS.show_badges,
        show_collaborators: DEFAULT_PROFILE_SETTINGS.show_collaborators,
        show_timeline: DEFAULT_PROFILE_SETTINGS.show_timeline,
        accepts_contact_requests: false,
      },
      products: [
        {
          user_id: "00000000-0000-4000-8000-000000000001",
          product_id: "p-1",
          status: "published",
          project_role: "frontend",
          role_label: "Frontend",
          featured_position: null,
          name: "Örnek Ürün",
        },
      ],
    },
  };
}

function setup(is_public = false, action?: SetProfileVisibilityAction) {
  const spy = vi.fn<SetProfileVisibilityAction>(
    action ?? (async (_s, fd) => ({ success: true, is_public: fd.get("is_public") === "true" })),
  );
  render(<ProfileVisibilityForm data={data(is_public)} action={spy} />);
  return { action: spy, user: userEvent.setup() };
}

describe("ProfileVisibilityForm (T-109)", () => {
  it("varsayılan kapalıdır (AC-7.2.1-01)", () => {
    setup();
    expect(screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" })).not.toBeChecked();
  });

  it("açmadan önce önizleme ve bilgilendirme gösterir, kaydetmez (AC-7.2.1-02)", async () => {
    const { action, user } = setup();

    await user.click(screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" }));

    const dialog = screen.getByRole("dialog", { name: "Profilini herkese aç" });
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByText(VISIBILITY_NOTICE)).toBeInTheDocument();
    // Paylaşım kartı notu (PO kararı 17 Ara).
    expect(screen.getByText(SHARE_PREVIEW_NOTE, { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Deneme Katılımcı")).toBeInTheDocument();
    expect(screen.getByText("Örnek Ürün")).toBeInTheDocument();
    expect(screen.getByText("Frontend")).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" })).not.toBeChecked();
  });

  it("Vazgeç kaydetmeden kapatır", async () => {
    const { action, user } = setup();
    await user.click(screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" }));
    await user.click(screen.getByRole("button", { name: "Vazgeç" }));

    expect(screen.getByRole("dialog", { hidden: true })).not.toHaveAttribute("open");
    expect(action).not.toHaveBeenCalled();
  });

  it("onayla is_public=true gönderir ve pencereyi kapatır", async () => {
    const { action, user } = setup();
    await user.click(screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" }));
    await user.click(screen.getByRole("button", { name: "Profilimi herkese aç" }));

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action.mock.calls[0][1].get("is_public")).toBe("true");
    await waitFor(() =>
      expect(screen.getByRole("dialog", { hidden: true })).not.toHaveAttribute("open"),
    );
    expect(await screen.findByText("Profilin artık herkese açık.")).toBeInTheDocument();
  });

  it("kapatmak onay istemeden is_public=false gönderir", async () => {
    const { action, user } = setup(true);
    const checkbox = screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" });
    expect(checkbox).toBeChecked();

    await user.click(checkbox);

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action.mock.calls[0][1].get("is_public")).toBe("false");
    expect(screen.getByRole("dialog", { hidden: true })).not.toHaveAttribute("open");
  });

  it("açma hatası pencerede gösterilir, pencere açık kalır", async () => {
    const { user } = setup(false, async () => ({ error: "Kaydedilemedi.", is_public: true }));
    await user.click(screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" }));
    await user.click(screen.getByRole("button", { name: "Profilimi herkese aç" }));

    const dialog = screen.getByRole("dialog", { name: "Profilini herkese aç" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Kaydedilemedi.");
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toContainElement(screen.getByRole("alert"));
  });

  it("kayıt sürerken 'Kaydediliyor…' görünür, odak kaybolmaz, ikinci tıklama gönderilmez", async () => {
    let resolve: (state: Awaited<ReturnType<SetProfileVisibilityAction>>) => void = () => {};
    const { action, user } = setup(true, () => new Promise((r) => (resolve = r)));
    const checkbox = screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" });

    await user.click(checkbox);
    await waitFor(() => expect(checkbox).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("status")).toHaveTextContent("Kaydediliyor…");
    expect(checkbox).not.toBeDisabled();
    expect(checkbox).toHaveFocus();

    await user.click(checkbox);
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { hidden: true })).not.toHaveAttribute("open");

    resolve({ success: true, is_public: false });
    await waitFor(() => expect(checkbox).toHaveAttribute("aria-disabled", "false"));
  });

  it("onay penceresinde kayıt sürerken butonlar odaklanabilir kalır, Vazgeç kapatmaz", async () => {
    let resolve: (state: Awaited<ReturnType<SetProfileVisibilityAction>>) => void = () => {};
    const { action, user } = setup(false, () => new Promise((r) => (resolve = r)));
    await user.click(screen.getByRole("checkbox", { name: "Profilim herkese açık olsun" }));
    const confirm = screen.getByRole("button", { name: "Profilimi herkese aç" });

    await user.click(confirm);
    const saving = await screen.findByRole("button", { name: "Kaydediliyor…" });
    expect(saving).toHaveAttribute("aria-disabled", "true");
    expect(saving).not.toBeDisabled();
    expect(saving).toHaveFocus();

    await user.click(saving);
    await user.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Profilini herkese aç" })).toHaveAttribute("open");

    resolve({ success: true, is_public: true });
    await waitFor(() =>
      expect(screen.getByRole("dialog", { hidden: true })).not.toHaveAttribute("open"),
    );
  });
});
