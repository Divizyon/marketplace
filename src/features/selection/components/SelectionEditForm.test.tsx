import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SELECTION_SAVED,
  SELECTION_STALE_ERROR,
  SELECTION_STALE_HELP,
  type UpdateSelectionState,
} from "../types";
import { SelectionEditForm } from "./SelectionEditForm";

const updateSelection =
  vi.fn<(prev: UpdateSelectionState, fd: FormData) => Promise<UpdateSelectionState>>();
vi.mock("../actions", () => ({
  updateSelection: (prev: UpdateSelectionState, fd: FormData) => updateSelection(prev, fd),
}));

// Sentetik veri.
const SELECTION_ID = "00000000-0000-4000-8000-0000000000aa";
const LOADED_AT = "2026-12-12T09:00:00.123456+00:00";
const INITIAL = {
  title: "Demo Günü seçkisi",
  description: "Sentetik açıklama.",
  event_date: "2027-01-15",
};

const onVersionChange = vi.fn<(updatedAt: string) => void>();

/** Sürümü SelectionDetail gibi üstte tutar (AC-4.1.3-05). */
function Harness() {
  const [version, setVersion] = useState(LOADED_AT);
  return (
    <SelectionEditForm
      selectionId={SELECTION_ID}
      updatedAt={version}
      onVersionChange={(next) => {
        onVersionChange(next);
        setVersion(next);
      }}
      initialValues={INITIAL}
    />
  );
}

function setup() {
  const user = userEvent.setup();
  const { container } = render(<Harness />);
  return {
    user,
    title: () => screen.getByLabelText(/^Başlık/),
    save: () => screen.getByRole("button", { name: /kaydet|kaydediliyor/i }),
    version: () => container.querySelector<HTMLInputElement>('input[name="updated_at"]')!,
  };
}

// jsdom'da confirm ve sayfa geçişi yoktur: uyarı penceresi taklit edilir, bağlantı geçişi durdurulur.
const confirm = vi.fn<(message?: string) => boolean>();
const stopNavigation = (event: MouseEvent) => {
  if (event.target instanceof HTMLAnchorElement) event.preventDefault();
};

beforeEach(() => {
  updateSelection.mockReset();
  updateSelection.mockResolvedValue({});
  onVersionChange.mockReset();
  confirm.mockReset();
  confirm.mockReturnValue(false);
  vi.spyOn(window, "confirm").mockImplementation(confirm);
  document.addEventListener("click", stopNavigation);
});

afterEach(() => {
  document.removeEventListener("click", stopNavigation);
  vi.restoreAllMocks();
});

describe("SelectionEditForm", () => {
  it("başlık, açıklama ve tarih kayıtlı değerlerle açılır; değişiklik yokken kaydetme kapalıdır (AC-4.1.3-02 · TS-F4.1-016)", () => {
    const { title, save } = setup();

    expect(title()).toHaveValue(INITIAL.title);
    expect(screen.getByLabelText(/^Kısa açıklama/)).toHaveValue(INITIAL.description);
    expect(screen.getByLabelText(/^Etkinlik tarihi/)).toHaveValue(INITIAL.event_date);
    expect(save()).toBeDisabled();
  });

  it("değiştirilen alanlar ve ekranın yüklediği sürüm sunucuya gider (AC-4.1.3-02, AC-4.1.3-05)", async () => {
    const { user, title, save } = setup();

    await user.clear(title());
    await user.type(title(), "Yeni başlık");
    await user.click(save());

    await waitFor(() => expect(updateSelection).toHaveBeenCalledTimes(1));
    const fd = updateSelection.mock.calls[0][1];
    expect(fd.get("id")).toBe(SELECTION_ID);
    expect(fd.get("updated_at")).toBe(LOADED_AT);
    expect(fd.get("title")).toBe("Yeni başlık");
  });

  it("geçersiz başlık sunucuya gönderilmez, alan hatası gösterilir (AC-4.1.3-02)", async () => {
    const { user, title, save } = setup();

    await user.clear(title());
    await user.type(title(), "ab");
    await user.click(save());

    expect(screen.getByText("Başlık en az 3 karakter olmalı, şu an 2.")).toBeInTheDocument();
    expect(updateSelection).not.toHaveBeenCalled();
  });

  it("kaydedilmemiş değişiklikte sayfadan ayrılırken uyarı çıkar; 'Vazgeç' değerleri geri alır (AC-4.1.3-02 · TS-F4.1-017)", async () => {
    const { user, title } = setup();
    const link = document.createElement("a");
    link.href = "/review";
    link.textContent = "İnceleme kuyruğu";
    document.body.append(link);

    await user.type(title(), " 2");
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(event);

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Kaydedilmemiş değişikliklerin"));
    expect(event.defaultPrevented).toBe(true);
    // Kullanıcı vazgeçti: guard olayı durdurur, sayfada kalınır.
    expect(title()).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(title()).toHaveValue(INITIAL.title);

    confirm.mockClear();
    link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    expect(confirm).not.toHaveBeenCalled();
    link.remove();
  });

  it("başarılı kayıttan sonra yeni sürüm kullanılır ve uyarı kalkar (AC-4.1.3-02, AC-4.1.3-05)", async () => {
    const NEW_VERSION = "2026-12-12T09:05:00.654321+00:00";
    updateSelection.mockImplementation(async (_prev, fd) => ({
      success: true,
      updated_at: NEW_VERSION,
      values: {
        title: String(fd.get("title")),
        description: String(fd.get("description")),
        event_date: String(fd.get("event_date")),
      },
    }));
    const { user, title, save, version } = setup();

    await user.type(title(), " 2");
    await user.click(save());

    expect(await screen.findByText(SELECTION_SAVED)).toBeInTheDocument();
    expect(version()).toHaveValue(NEW_VERSION);
    expect(onVersionChange).toHaveBeenCalledWith(NEW_VERSION);
    expect(save()).toBeDisabled();
  });

  it("eski ekran yeni kaydın üstüne yazamaz: uyarı ve 'Güncel hali yükle' gösterilir, girilenler korunur (AC-4.1.3-05 · TS-F4.1-020)", async () => {
    updateSelection.mockImplementation(async (_prev, fd) => ({
      stale: true,
      error: SELECTION_STALE_ERROR,
      values: {
        title: String(fd.get("title")),
        description: String(fd.get("description")),
        event_date: String(fd.get("event_date")),
      },
    }));
    const { user, title, save, version } = setup();

    await user.clear(title());
    await user.type(title(), "Eski ekrandan başlık");
    await user.click(save());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(SELECTION_STALE_ERROR);
    expect(alert).toHaveTextContent(SELECTION_STALE_HELP);
    expect(screen.getByRole("button", { name: "Güncel hali yükle" })).toBeInTheDocument();
    expect(screen.queryByText(SELECTION_SAVED)).not.toBeInTheDocument();
    expect(title()).toHaveValue("Eski ekrandan başlık");
    expect(version()).toHaveValue(LOADED_AT);
  });
});
