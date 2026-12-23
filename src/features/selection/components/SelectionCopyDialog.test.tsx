import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COPY_TITLE_AUTO_HELP,
  SELECTION_DUPLICATE_TITLE,
  SELECTION_HINT_MESSAGES,
  SELECTION_NOT_FOUND,
  type CopySelectionState,
} from "../types";
import { PAST_EVENT_DATE_WARNING } from "../warnings";
import { SelectionCopyDialog } from "./SelectionCopyDialog";

const copySelection =
  vi.fn<(prev: CopySelectionState, fd: FormData) => Promise<CopySelectionState>>();
vi.mock("../actions", () => ({
  copySelection: (prev: CopySelectionState, fd: FormData) => copySelection(prev, fd),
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

beforeEach(() => {
  copySelection.mockReset();
  copySelection.mockResolvedValue({});
});

// Sentetik veri.
const SOURCE_ID = "00000000-0000-4000-8000-0000000000aa";
const COPY_ID = "00000000-0000-4000-8000-0000000000cc";

async function open(props: { title?: string; unpublishedCount?: number } = {}) {
  const user = userEvent.setup();
  render(
    <SelectionCopyDialog
      sourceId={SOURCE_ID}
      sourceTitle={props.title ?? "Demo Günü seçkisi"}
      copyId={COPY_ID}
      unpublishedCount={props.unpublishedCount ?? 0}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Seçkiyi kopyala" }));
  const dialog = screen.getByRole("dialog", { name: "Seçkiyi kopyala" });
  return {
    user,
    dialog,
    title: () => within(dialog).getByLabelText(/^Başlık/),
    date: () => within(dialog).getByLabelText(/^Etkinlik tarihi/),
    submit: () => within(dialog).getByRole("button", { name: /^Kopyala$|Kopyalanıyor/ }),
  };
}

describe("SelectionCopyDialog (T-070)", () => {
  it("başlık varsayılan '(Kopya)' ve 3–100 sayaçlı, tarih boş ve zorunlu açılır (AC-4.1.7-01 · TS-F4.1-036)", async () => {
    const { title, date } = await open();

    expect(title()).toHaveValue("Demo Günü seçkisi (Kopya)");
    expect(screen.getByText("Başlık (3–100 karakter)", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("25/100")).toBeInTheDocument();
    expect(date()).toHaveValue("");
    expect(date()).toBeRequired();
  });

  it("uzun başlıkta '(Kopya)' korunur, başlık 100 karaktere kısaltılır (AC-4.1.7-01)", async () => {
    const { title } = await open({ title: "a".repeat(100) });
    expect(title()).toHaveValue(`${"a".repeat(92)} (Kopya)`);
  });

  it("tarih seçilmeden kopyalanmaz; geçmiş tarih yalnız uyarıdır (AC-4.1.7-01)", async () => {
    const { user, date, submit } = await open();

    await user.click(submit());
    expect(screen.getByText("Etkinlik tarihini seç.")).toBeInTheDocument();
    expect(copySelection).not.toHaveBeenCalled();

    await user.type(date(), "2020-01-01");
    expect(screen.getByText(PAST_EVENT_DATE_WARNING)).toBeInTheDocument();
    await user.click(submit());
    await waitFor(() => expect(copySelection).toHaveBeenCalledTimes(1));
  });

  it("formdaki id, kaynak, başlık ve tarih gönderilir; istatistik ya da bağlantı alanı yoktur (AC-4.1.7-01, -03)", async () => {
    const { user, title, date, submit } = await open();

    await user.clear(title());
    await user.type(title(), "Bahar Demo Günü");
    await user.type(date(), "2027-04-10");
    await user.click(submit());

    await waitFor(() => expect(copySelection).toHaveBeenCalledTimes(1));
    const fd = copySelection.mock.calls[0][1];
    expect(Object.fromEntries(fd.entries())).toEqual({
      id: COPY_ID,
      source_id: SOURCE_ID,
      title: "Bahar Demo Günü",
      title_auto: "0",
      event_date: "2027-04-10",
    });
  });

  it("öneri değiştirilmezse benzersiz adı veritabanının seçeceği bildirilir ve işaret gönderilir (T-170)", async () => {
    const { user, title, date, submit } = await open();
    expect(screen.getByText(COPY_TITLE_AUTO_HELP)).toBeInTheDocument();

    await user.type(date(), "2027-04-10");
    await user.click(submit());
    await waitFor(() => expect(copySelection).toHaveBeenCalledTimes(1));
    expect(copySelection.mock.calls[0][1].get("title_auto")).toBe("1");

    await user.type(title(), "!");
    expect(screen.queryByText(COPY_TITLE_AUTO_HELP)).not.toBeInTheDocument();
  });

  it("kopyanın kopyasında Kopya eki atılır, kökten '(Kopya)' önerilir (T-170)", async () => {
    const { title } = await open({ title: "Demo Günü seçkisi (Kopya 2)" });
    expect(title()).toHaveValue("Demo Günü seçkisi (Kopya)");
  });

  it("elle yazılan başlık çakışırsa sunucunun hatası alanın altında gösterilir (T-170 · AC-4.1.1-03)", async () => {
    copySelection.mockResolvedValue({
      values: { title: "Bahar Demo Günü", event_date: "2027-04-10" },
      fieldErrors: { title: SELECTION_DUPLICATE_TITLE },
    });
    const { user, title, date, submit } = await open();
    await user.clear(title());
    await user.type(title(), "Bahar Demo Günü");
    await user.type(date(), "2027-04-10");
    await user.click(submit());

    expect(await screen.findByText(SELECTION_DUPLICATE_TITLE)).toBeInTheDocument();
  });

  it("yayında olmayan ürün sayısı formda önceden bildirilir; hepsi yayındaysa bildirim yok (AC-4.1.7-02 · TS-F4.1-037)", async () => {
    const { dialog } = await open({ unpublishedCount: 2 });
    expect(dialog).toHaveTextContent("2 ürün yayında olmadığı için kopyalanmayacak.");
  });

  it("hepsi yayındaysa alınmayan ürün bildirimi gösterilmez (AC-4.1.7-02)", async () => {
    const { dialog } = await open();
    expect(dialog).not.toHaveTextContent("kopyalanmayacak");
  });

  it("çift tıklamada tek kopya isteği gider (çift kayıt engeli)", async () => {
    let finish: (value: CopySelectionState) => void = () => {};
    copySelection.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { user, date, submit } = await open();

    await user.type(date(), "2027-04-10");
    await user.dblClick(submit());

    await waitFor(() => expect(submit()).toBeDisabled());
    expect(submit()).toHaveTextContent("Kopyalanıyor…");
    expect(copySelection).toHaveBeenCalledTimes(1);
    finish({});
  });

  it("hata dönüşünden sonraki tekrar gönderim aynı id'yi taşır; veritabanı yeni kopya açmaz", async () => {
    copySelection.mockResolvedValueOnce({
      values: { title: "Demo Günü seçkisi (Kopya)", event_date: "2027-04-10" },
      error: "İşlem şu an yapılamadı. Bilgilerin korunuyor; tekrar dene.",
    });
    const { user, date, submit } = await open();

    await user.type(date(), "2027-04-10");
    await user.click(submit());
    await screen.findByText(/İşlem şu an yapılamadı/);
    await user.click(submit());

    await waitFor(() => expect(copySelection).toHaveBeenCalledTimes(2));
    expect(copySelection.mock.calls.map(([, fd]) => fd.get("id"))).toEqual([COPY_ID, COPY_ID]);
  });

  it("kaynak bulunamadı ve alan hint'i Türkçe metinle gösterilir; girilenler korunur", async () => {
    copySelection.mockResolvedValueOnce({
      values: { title: "Bahar", event_date: "2027-04-10" },
      error: SELECTION_NOT_FOUND,
    });
    const { user, date, submit, title } = await open();
    await user.type(date(), "2027-04-10");
    await user.click(submit());
    expect(await screen.findByText(SELECTION_NOT_FOUND)).toBeInTheDocument();
    expect(title()).toHaveValue("Demo Günü seçkisi (Kopya)");

    copySelection.mockResolvedValueOnce({
      values: { title: "Demo Günü seçkisi (Kopya)", event_date: "2027-04-10" },
      fieldErrors: { title: SELECTION_HINT_MESSAGES.title_length },
    });
    await user.click(submit());
    expect(await screen.findByText(SELECTION_HINT_MESSAGES.title_length)).toBeInTheDocument();
  });

  it("Vazgeç pencereyi kapatır, kopya isteği gitmez", async () => {
    const { user, dialog } = await open();
    await user.click(within(dialog).getByRole("button", { name: "Vazgeç" }));

    expect(dialog).not.toHaveAttribute("open");
    expect(copySelection).not.toHaveBeenCalled();
  });
});
