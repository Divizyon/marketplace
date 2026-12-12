import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateSelectionState } from "../types";
import { PAST_EVENT_DATE_WARNING, SAME_TITLE_WARNING } from "../warnings";
import { SelectionCreateForm } from "./SelectionCreateForm";

const createSelection =
  vi.fn<(prev: CreateSelectionState, fd: FormData) => Promise<CreateSelectionState>>();
const checkSameSelectionTitle = vi.fn<(title: string) => Promise<boolean>>();
vi.mock("../actions", () => ({
  createSelection: (prev: CreateSelectionState, fd: FormData) => createSelection(prev, fd),
  checkSameSelectionTitle: (title: string) => checkSameSelectionTitle(title),
}));

const SELECTION_ID = "00000000-0000-4000-8000-0000000000aa";

function setup() {
  const user = userEvent.setup();
  render(<SelectionCreateForm selectionId={SELECTION_ID} />);
  return {
    user,
    title: () => screen.getByLabelText(/^Başlık/),
    description: () => screen.getByLabelText(/^Kısa açıklama/),
    date: () => screen.getByLabelText(/^Etkinlik tarihi/),
    submit: () => screen.getByRole("button", { name: /seçki oluştur|oluşturuluyor/i }),
  };
}

beforeEach(() => {
  createSelection.mockReset();
  createSelection.mockResolvedValue({});
  checkSameSelectionTitle.mockReset();
  checkSameSelectionTitle.mockResolvedValue(false);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("SelectionCreateForm", () => {
  it("başlık, kısa açıklama ve etkinlik tarihi alanlarını sınırlarıyla gösterir (AC-4.1.1-02 · TS-F4.1-001)", () => {
    const { title, description, date } = setup();

    expect(screen.getByText("Başlık (3–100 karakter)", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Kısa açıklama (en fazla 300 karakter)")).toBeInTheDocument();
    expect(title()).toHaveAttribute("type", "text");
    expect(description().tagName).toBe("TEXTAREA");
    expect(date()).toHaveAttribute("type", "date");
    expect(screen.getByText("0/100")).toBeInTheDocument();
    expect(screen.getByText("0/300")).toBeInTheDocument();
  });

  it("karakter sayacı yazdıkça güncellenir ve sınırda yazım durur (AC-4.1.1-02 · TS-F4.1-003)", async () => {
    const { user, title, description } = setup();

    await user.type(title(), "  Demo  ");
    expect(screen.getByText("4/100")).toBeInTheDocument();

    await user.click(description());
    await user.paste("a".repeat(305));
    expect(description()).toHaveValue("a".repeat(300));
    expect(screen.getByText("300/300")).toBeInTheDocument();
  });

  it("hatalı alanları vurgular, ilk hatalı alana odaklanır ve gönderim yapmaz (AC-4.1.1-04 · TS-F4.1-004)", async () => {
    const { user, title, date, submit } = setup();

    await user.type(title(), "ab");
    await user.click(submit());

    expect(createSelection).not.toHaveBeenCalled();
    expect(title()).toHaveAttribute("aria-invalid", "true");
    expect(date()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Başlık en az 3 karakter olmalı, şu an 2.")).toBeInTheDocument();
    expect(screen.getByText("Etkinlik tarihini seç.")).toBeInTheDocument();
    expect(title()).toHaveFocus();

    // Hata düzeltildikçe vurgu kalkar.
    await user.type(title(), "c");
    expect(title()).not.toHaveAttribute("aria-invalid");
  });

  it("geçmiş tarihte uyarı gösterir ama gönderimi engellemez (AC-4.1.1-03 · TS-F4.1-005)", async () => {
    const { user, title, date, submit } = setup();

    await user.type(title(), "Geçmiş etkinlik");
    await user.type(date(), "2020-05-01");
    expect(screen.getByRole("status")).toHaveTextContent(PAST_EVENT_DATE_WARNING);

    await user.click(submit());
    await waitFor(() => expect(createSelection).toHaveBeenCalledOnce());
    const fd = createSelection.mock.calls[0][1];
    expect(fd.get("event_date")).toBe("2020-05-01");
  });

  it("aynı başlık başlık alanından çıkınca kontrol edilir; uyarı gönderimi engellemez, başlık değişince kalkar (AC-4.1.1-03 · TS-F4.1-006)", async () => {
    checkSameSelectionTitle.mockResolvedValue(true);
    const { user, title, description } = setup();

    await user.type(title(), "Demo Günü");
    expect(checkSameSelectionTitle).not.toHaveBeenCalled();
    await user.click(description());

    expect(await screen.findByText(SAME_TITLE_WARNING)).toBeInTheDocument();
    expect(checkSameSelectionTitle).toHaveBeenCalledTimes(1);
    expect(checkSameSelectionTitle).toHaveBeenCalledWith("Demo Günü");

    await user.type(title(), " 2");
    expect(screen.queryByText(SAME_TITLE_WARNING)).not.toBeInTheDocument();
  });

  it("gelecek tarihte uyarı göstermez", async () => {
    const { user, date } = setup();
    await user.type(date(), "2999-01-01");
    expect(screen.queryByText(PAST_EVENT_DATE_WARNING)).not.toBeInTheDocument();
  });

  it("sunucu hatasında hata gösterilir ve girilenler korunur (AC-4.1.1-05 · TS-F4.1-007)", async () => {
    createSelection.mockResolvedValue({
      error: "Seçki şu an oluşturulamıyor.",
      values: { title: "Demo Günü", description: "Açıklama", event_date: "2999-01-01" },
    });
    const { user, title, description, date, submit } = setup();

    await user.type(title(), "Demo Günü");
    await user.type(description(), "Açıklama");
    await user.type(date(), "2999-01-01");
    await user.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent("Seçki şu an oluşturulamıyor.");
    expect(title()).toHaveValue("Demo Günü");
    expect(description()).toHaveValue("Açıklama");
    expect(date()).toHaveValue("2999-01-01");
  });

  it("sunucunun alan hatalarını vurgular (AC-4.1.1-04)", async () => {
    createSelection.mockResolvedValue({
      fieldErrors: { title: "Başlık en fazla 100 karakter olabilir, şu an 101." },
    });
    const { user, title, date, submit } = setup();

    await user.type(title(), "Demo Günü");
    await user.type(date(), "2999-01-01");
    await user.click(submit());

    expect(
      await screen.findByText("Başlık en fazla 100 karakter olabilir, şu an 101."),
    ).toBeInTheDocument();
    expect(title()).toHaveAttribute("aria-invalid", "true");
  });

  it("gönderim sürerken düğme kilitlenir; her gönderim aynı seçki id'sini taşır (AC-4.1.1-05 · TS-F4.1-008)", async () => {
    let finish: (state: CreateSelectionState) => void = () => {};
    createSelection.mockImplementationOnce(
      () => new Promise<CreateSelectionState>((resolve) => (finish = resolve)),
    );
    const { user, title, date, submit } = setup();

    await user.type(title(), "Demo Günü");
    await user.type(date(), "2999-01-01");
    await user.click(submit());

    await waitFor(() => expect(submit()).toBeDisabled());
    expect(submit()).toHaveTextContent("Oluşturuluyor…");
    await user.click(submit());
    expect(createSelection).toHaveBeenCalledOnce();

    await act(async () => finish({ error: "Geçici hata." }));
    await waitFor(() => expect(submit()).toBeEnabled());
    await user.click(submit());
    await waitFor(() => expect(createSelection).toHaveBeenCalledTimes(2));

    const ids = createSelection.mock.calls.map(([, fd]) => fd.get("id"));
    expect(ids).toEqual([SELECTION_ID, SELECTION_ID]);
  });
});
