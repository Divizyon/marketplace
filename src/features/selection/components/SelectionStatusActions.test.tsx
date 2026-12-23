import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SELECTION_ARCHIVE_KEEPS,
  SELECTION_ARCHIVE_REQUIRES_CLOSE,
  SELECTION_ARCHIVED,
  SELECTION_CLOSED,
  SELECTION_DUPLICATE_TITLE,
  SELECTION_HINT_MESSAGES,
  SELECTION_PUBLISHED,
  SELECTION_STALE_ERROR,
  SELECTION_UNARCHIVE_TITLE_CONFLICT,
  SELECTION_UNARCHIVED,
  type SelectionStatus,
} from "../types";
import { SelectionStatusActions } from "./SelectionStatusActions";

const { publishSelection, closeSelection, archiveSelection, unarchiveSelection } = vi.hoisted(
  () => ({
    publishSelection: vi.fn(),
    closeSelection: vi.fn(),
    archiveSelection: vi.fn(),
    unarchiveSelection: vi.fn(),
  }),
);
vi.mock("../actions", () => ({
  publishSelection,
  closeSelection,
  archiveSelection,
  unarchiveSelection,
}));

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

const onVersionChange = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  publishSelection.mockResolvedValue({ ok: true, updated_at: NEW_VERSION });
  closeSelection.mockResolvedValue({ ok: true, updated_at: NEW_VERSION });
  archiveSelection.mockResolvedValue({ ok: true, updated_at: NEW_VERSION });
  unarchiveSelection.mockResolvedValue({ ok: true, updated_at: NEW_VERSION });
});

function setup(
  status: SelectionStatus,
  {
    productCount = 3,
    unpublishedCount = 0,
  }: { productCount?: number; unpublishedCount?: number } = {},
) {
  render(
    <SelectionStatusActions
      selectionId={ID}
      title="Demo Günü seçkisi"
      status={status}
      version={VERSION}
      onVersionChange={onVersionChange}
      productCount={productCount}
      unpublishedCount={unpublishedCount}
    />,
  );
  return { user: userEvent.setup() };
}

describe("SelectionStatusActions (T-068)", () => {
  it("Taslak seçki onayla yayımlanır; ekranın sürümü gider, yeni sürüm geri yazılır (AC-4.1.5-01)", async () => {
    const { user } = setup("draft");

    expect(screen.queryByRole("button", { name: "Kapat" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Yayınla" }));
    const dialog = screen.getByRole("dialog", { name: "Seçkiyi yayınla" });
    expect(dialog).toHaveTextContent("“Demo Günü seçkisi” Yayında olacak.");
    expect(publishSelection).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Yayınla" }));
    expect(publishSelection).toHaveBeenCalledWith(ID, VERSION);
    expect(onVersionChange).toHaveBeenCalledWith(NEW_VERSION);
    expect(await screen.findByRole("status")).toHaveTextContent(SELECTION_PUBLISHED);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("'Vazgeç' yayımlamaz", async () => {
    const { user } = setup("draft");
    await user.click(screen.getByRole("button", { name: "Yayınla" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Vazgeç" }));

    expect(publishSelection).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("yayında olmayan ürün varsa onayda sayısı ve uyarı görünür, yayımlama engellenmez (AC-4.1.5-01)", async () => {
    const { user } = setup("draft", { unpublishedCount: 2 });
    await user.click(screen.getByRole("button", { name: "Yayınla" }));
    const dialog = screen.getByRole("dialog", { name: "Seçkiyi yayınla" });

    expect(dialog).toHaveTextContent("2 ürün artık yayında değil.");
    expect(dialog).toHaveTextContent("Ziyaretçiler bu ürünleri seçkide görmez.");
    await user.click(within(dialog).getByRole("button", { name: "Yayınla" }));
    expect(publishSelection).toHaveBeenCalledWith(ID, VERSION);
  });

  it("ürünsüz seçkide Yayınla pasiftir ve nedenini söyler (AC-4.1.5-01)", () => {
    setup("draft", { productCount: 0 });
    const button = screen.getByRole("button", { name: "Yayınla" });

    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(SELECTION_HINT_MESSAGES.no_products);
  });

  it("sunucudan no_products gelirse aynı metin gösterilir", async () => {
    publishSelection.mockResolvedValue({ ok: false, error: SELECTION_HINT_MESSAGES.no_products });
    const { user } = setup("draft");
    await user.click(screen.getByRole("button", { name: "Yayınla" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Yayınla" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(SELECTION_HINT_MESSAGES.no_products);
    expect(onVersionChange).not.toHaveBeenCalled();
  });

  it("Yayında seçki onayla kapatılır (AC-4.1.5-04)", async () => {
    const { user } = setup("published");

    expect(screen.queryByRole("button", { name: "Yayınla" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Kapat" }));
    const dialog = screen.getByRole("dialog", { name: "Seçkiyi kapat" });
    expect(dialog).toHaveTextContent("Kısa bağlantı ve QR kodları hemen çalışmayı bırakır");

    await user.click(within(dialog).getByRole("button", { name: "Kapat" }));
    expect(closeSelection).toHaveBeenCalledWith(ID, VERSION);
    expect(await screen.findByRole("status")).toHaveTextContent(SELECTION_CLOSED);
  });

  it("Kapalı seçki yeniden yayımlanabilir (AC-4.1.5-04)", async () => {
    const { user } = setup("closed");
    await user.click(screen.getByRole("button", { name: "Yayınla" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Yayınla" }));

    expect(publishSelection).toHaveBeenCalledWith(ID, VERSION);
  });

  it("başka biri değiştirdiyse uyarı ve 'Güncel hali yükle' gösterilir (AC-4.1.3-05 kalıbı)", async () => {
    closeSelection.mockResolvedValue({ ok: false, stale: true, error: SELECTION_STALE_ERROR });
    const { user } = setup("published");
    await user.click(screen.getByRole("button", { name: "Kapat" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Kapat" }));

    expect(await screen.findByText(SELECTION_STALE_ERROR)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Güncel hali yükle" })).toBeInTheDocument();
  });

  it("Arşivdeki seçkide yalnız 'Geri Getir' vardır: Yayınla, Kapat ve Arşive Kaldır yoktur (AC-4.1.6-02)", () => {
    setup("archived");
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Geri Getir",
    ]);
  });
});

describe("SelectionStatusActions · arşiv (T-069)", () => {
  it.each(["draft", "closed"] as const)(
    "%s seçki onayla arşive kaldırılır; pencerede silinmediği yazar (AC-4.1.6-01 · TS-F4.1-032)",
    async (status) => {
      const { user } = setup(status);

      await user.click(screen.getByRole("button", { name: "Arşive Kaldır" }));
      const dialog = screen.getByRole("dialog", { name: "Seçkiyi arşive kaldır" });
      expect(dialog).toHaveTextContent(SELECTION_ARCHIVE_KEEPS);
      expect(archiveSelection).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole("button", { name: "Arşive Kaldır" }));
      expect(archiveSelection).toHaveBeenCalledWith(ID, VERSION);
      expect(onVersionChange).toHaveBeenCalledWith(NEW_VERSION);
      expect(await screen.findByRole("status")).toHaveTextContent(SELECTION_ARCHIVED);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  it("'Vazgeç' arşivlemez", async () => {
    const { user } = setup("draft");
    await user.click(screen.getByRole("button", { name: "Arşive Kaldır" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Vazgeç" }));

    expect(archiveSelection).not.toHaveBeenCalled();
  });

  it("Yayında seçkide arşiv butonu yoktur; önce kapatılması gerektiği yazar (AC-4.1.6-01 · TS-F4.1-033)", () => {
    setup("published");

    expect(screen.queryByRole("button", { name: "Arşive Kaldır" })).not.toBeInTheDocument();
    expect(screen.getByText(SELECTION_ARCHIVE_REQUIRES_CLOSE)).toBeInTheDocument();
  });

  it("sunucu Yayında seçkiyi reddederse aynı açıklama hata olarak görünür (AC-4.1.6-01)", async () => {
    archiveSelection.mockResolvedValue({ ok: false, error: SELECTION_ARCHIVE_REQUIRES_CLOSE });
    const { user } = setup("closed");
    await user.click(screen.getByRole("button", { name: "Arşive Kaldır" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Arşive Kaldır" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(SELECTION_ARCHIVE_REQUIRES_CLOSE);
    expect(onVersionChange).not.toHaveBeenCalled();
  });

  it("Arşivdeki seçki onayla geri getirilir (AC-4.1.6-03 · TS-F4.1-035)", async () => {
    const { user } = setup("archived");

    await user.click(screen.getByRole("button", { name: "Geri Getir" }));
    const dialog = screen.getByRole("dialog", { name: "Seçkiyi geri getir" });
    expect(dialog).toHaveTextContent("önceki durumuna dönecek");
    expect(dialog).toHaveTextContent("olduğu gibi korunur");

    await user.click(within(dialog).getByRole("button", { name: "Geri Getir" }));
    expect(unarchiveSelection).toHaveBeenCalledWith(ID, VERSION);
    expect(onVersionChange).toHaveBeenCalledWith(NEW_VERSION);
    expect(await screen.findByRole("status")).toHaveTextContent(SELECTION_UNARCHIVED);
  });

  it("geri getirmede başka biri değiştirdiyse 'Güncel hali yükle' gösterilir (AC-4.1.3-05 kalıbı)", async () => {
    unarchiveSelection.mockResolvedValue({ ok: false, stale: true, error: SELECTION_STALE_ERROR });
    const { user } = setup("archived");
    await user.click(screen.getByRole("button", { name: "Geri Getir" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Geri Getir" }),
    );

    expect(await screen.findByText(SELECTION_STALE_ERROR)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Güncel hali yükle" })).toBeInTheDocument();
  });
  describe("geri getirmede başlık çakışması (T-170 · PO kararı 21 Ara)", () => {
    const CONFLICT = {
      ok: false,
      error: SELECTION_UNARCHIVE_TITLE_CONFLICT,
      title_conflict: { suggested_title: "Demo Günü seçkisi (2)" },
    };

    async function openRename() {
      unarchiveSelection.mockResolvedValueOnce(CONFLICT);
      const { user } = setup("archived");
      await user.click(screen.getByRole("button", { name: "Geri Getir" }));
      await user.click(
        within(screen.getByRole("dialog", { name: "Seçkiyi geri getir" })).getByRole("button", {
          name: "Geri Getir",
        }),
      );
      const dialog = await screen.findByRole("dialog", { name: "Seçkiye yeni ad ver" });
      return { user, dialog };
    }

    it("çakışmada yeni ad penceresi açılır, önerilen ad dolu gelir; hata bildirimi gösterilmez", async () => {
      const { dialog } = await openRename();

      expect(dialog).toHaveTextContent(SELECTION_UNARCHIVE_TITLE_CONFLICT);
      expect(within(dialog).getByLabelText(/^Yeni ad/)).toHaveValue("Demo Günü seçkisi (2)");
      expect(onVersionChange).not.toHaveBeenCalled();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("önerilen adla geri getirilir; yeni sürüm ekrana döner, başarı bildirilir", async () => {
      const { user, dialog } = await openRename();
      await user.click(within(dialog).getByRole("button", { name: "Geri Getir" }));

      expect(unarchiveSelection).toHaveBeenLastCalledWith(ID, VERSION, "Demo Günü seçkisi (2)");
      expect(onVersionChange).toHaveBeenCalledWith(NEW_VERSION);
      expect(await screen.findByRole("status")).toHaveTextContent(SELECTION_UNARCHIVED);
      expect(screen.queryByRole("dialog", { name: "Seçkiye yeni ad ver" })).not.toBeInTheDocument();
    });

    it("yazılan ad da çakışırsa pencere açık kalır, hata alanın altında gösterilir", async () => {
      const { user, dialog } = await openRename();
      unarchiveSelection.mockResolvedValueOnce({
        ...CONFLICT,
        title_conflict: {
          suggested_title: "Demo Günü seçkisi (3)",
          field_error: SELECTION_DUPLICATE_TITLE,
        },
      });
      await user.click(within(dialog).getByRole("button", { name: "Geri Getir" }));

      expect(await within(dialog).findByText(SELECTION_DUPLICATE_TITLE)).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Seçkiye yeni ad ver" })).toBeInTheDocument();
      expect(onVersionChange).not.toHaveBeenCalled();
    });

    it("Vazgeç pencereyi kapatır, seçki arşivde kalır", async () => {
      const { user, dialog } = await openRename();
      await user.click(within(dialog).getByRole("button", { name: "Vazgeç" }));

      expect(screen.queryByRole("dialog", { name: "Seçkiye yeni ad ver" })).not.toBeInTheDocument();
      expect(unarchiveSelection).toHaveBeenCalledTimes(1);
    });
  });
});
