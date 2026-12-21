import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SELECTION_DUPLICATE_TITLE,
  SELECTION_STALE_ERROR,
  SELECTION_UNARCHIVE_TITLE_CONFLICT,
} from "../types";
import { SelectionUnarchiveDialog } from "./SelectionUnarchiveDialog";

const { unarchiveSelection } = vi.hoisted(() => ({ unarchiveSelection: vi.fn() }));
vi.mock("../actions", () => ({ unarchiveSelection }));

// jsdom <dialog>.showModal/close desteklemez; yalnızca `open` özniteliğini taklit eder.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

// Sentetik veri.
const ID = "00000000-0000-4000-8000-0000000000aa";
const VERSION = "2026-12-12T09:00:00.123456+00:00";
const NEW_VERSION = "2026-12-12T09:05:00.654321+00:00";

const onUnarchived = vi.fn();
const onFailed = vi.fn();
const onCancel = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  unarchiveSelection.mockResolvedValue({ ok: true, updated_at: NEW_VERSION });
});

function setup(suggestedTitle = "Demo Günü (2)") {
  render(
    <SelectionUnarchiveDialog
      selectionId={ID}
      version={VERSION}
      suggestedTitle={suggestedTitle}
      onUnarchived={onUnarchived}
      onFailed={onFailed}
      onCancel={onCancel}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Seçkiye yeni ad ver" });
  return {
    user: userEvent.setup(),
    dialog,
    field: () => within(dialog).getByLabelText(/^Yeni ad/),
    confirm: () => within(dialog).getByRole("button", { name: /Geri Getir|Geri getiriliyor/ }),
  };
}

describe("SelectionUnarchiveDialog (T-170 · PO kararı 21 Ara)", () => {
  it("çakışma metniyle açılır, ad alanı önerilen adla dolu gelir", () => {
    const { dialog, field } = setup();
    expect(dialog).toHaveTextContent(SELECTION_UNARCHIVE_TITLE_CONFLICT);
    expect(field()).toHaveValue("Demo Günü (2)");
  });

  it("değiştirilen ad sunucuya gider; başarıda yeni sürüm bildirilir", async () => {
    const { user, field, confirm } = setup();
    await user.clear(field());
    await user.type(field(), "Bahar Demo Günü");
    await user.click(confirm());

    expect(unarchiveSelection).toHaveBeenCalledWith(ID, VERSION, "Bahar Demo Günü");
    expect(onUnarchived).toHaveBeenCalledWith(NEW_VERSION);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("geçersiz ad sunucuya gitmez; sınır hatası alanın altında gösterilir", async () => {
    const { user, field, confirm, dialog } = setup();
    await user.clear(field());
    await user.type(field(), "ab");
    await user.click(confirm());

    expect(unarchiveSelection).not.toHaveBeenCalled();
    expect(
      within(dialog).getByText("Başlık en az 3 karakter olmalı, şu an 2."),
    ).toBeInTheDocument();
  });

  it("yazılan ad da çakışırsa hata alanın altında gösterilir, ad değişince kalkar", async () => {
    unarchiveSelection.mockResolvedValue({
      ok: false,
      error: SELECTION_UNARCHIVE_TITLE_CONFLICT,
      title_conflict: { suggested_title: "Demo Günü (3)", field_error: SELECTION_DUPLICATE_TITLE },
    });
    const { user, field, confirm, dialog } = setup();
    await user.click(confirm());

    expect(await within(dialog).findByText(SELECTION_DUPLICATE_TITLE)).toBeInTheDocument();
    expect(onUnarchived).not.toHaveBeenCalled();
    expect(onFailed).not.toHaveBeenCalled();

    await user.type(field(), "!");
    expect(within(dialog).queryByText(SELECTION_DUPLICATE_TITLE)).not.toBeInTheDocument();
  });

  it("ad dışındaki hatalar (eski sürüm vb.) çağırana bırakılır", async () => {
    const stale = { ok: false, stale: true, error: SELECTION_STALE_ERROR };
    unarchiveSelection.mockResolvedValue(stale);
    const { user, confirm } = setup();
    await user.click(confirm());

    expect(onFailed).toHaveBeenCalledWith(stale);
  });

  it("Vazgeç çağırana bildirilir, istek gitmez", async () => {
    const { user, dialog } = setup();
    await user.click(within(dialog).getByRole("button", { name: "Vazgeç" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(unarchiveSelection).not.toHaveBeenCalled();
  });
});
