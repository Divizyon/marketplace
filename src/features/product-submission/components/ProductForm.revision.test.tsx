import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RevisionActionState } from "../revision-types";
import type { ProductDraft, ProductFormOptions, SaveDraftState } from "../types";
import {
  ProductForm,
  SAVE_REVISION_MESSAGES,
  type ProductFormRevision,
  type SavedRevision,
} from "./ProductForm";

// Taslak action'ı bu modda çağrılmamalı.
const saveDraft = vi.fn<(prev: SaveDraftState, fd: FormData) => Promise<SaveDraftState>>();
vi.mock("../actions", () => ({
  saveDraft: (prev: SaveDraftState, fd: FormData) => saveDraft(prev, fd),
}));

type RevisionAction = (prev: RevisionActionState, fd: FormData) => Promise<RevisionActionState>;
const save = vi.fn<RevisionAction>();
const submit = vi.fn<RevisionAction>();

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
const V1 = "2026-12-05T10:00:00+00:00";
const V2 = "2026-12-05T10:05:00+00:00";

// Sentetik seçenekler ve değerler.
const OPTIONS: ProductFormOptions = {
  sprints: [],
  categories: [{ value: "cat_a", label: "Kategori A" }],
  platforms: [{ value: "plat_a", label: "Platform A" }],
  sources: [{ value: "src_a", label: "Kaynak A" }],
  partners: [{ value: "partner-1", label: "Partner A" }],
  technologies: [
    { value: "t1", label: "T1" },
    { value: "t2", label: "T2" },
  ],
  maturity_levels: [
    { value: "beta", label: "Beta", description: null },
    { value: "live", label: "Yayında", description: null },
  ],
};

const VALUES: ProductDraft = {
  name: "Yayındaki Ürün",
  summary: "Yayındaki özet metni burada duruyor.",
  description: "Yayındaki açıklama",
  category: "cat_a",
  platforms: ["plat_a"],
  source: "src_a",
  slug: "yayindaki-urun",
  partner_id: null,
  sprint_id: null,
  technologies: ["t1"],
  maturity: "beta",
  support_email: null,
};

function renderRevision({
  current = null,
  locked = false,
  values = VALUES,
}: { current?: SavedRevision | null; locked?: boolean; values?: ProductDraft } = {}) {
  const revision: ProductFormRevision = { actions: { save, submit }, current, locked };
  return render(
    <ProductForm
      mode="revision"
      options={OPTIONS}
      newProductId={PRODUCT_ID}
      initial={{ values, updatedAt: current?.updated_at ?? "" }}
      revision={revision}
    />,
  );
}

const saveButton = () => screen.getByRole("button", { name: "Değişiklikleri kaydet" });
const submitButton = () => screen.getByRole("button", { name: "İncelemeye Gönder" });
const unloadPrevented = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue({
    success: true,
    revision: { id: REVISION_ID, updated_at: V2 },
    hasChanges: true,
  });
  submit.mockResolvedValue({ success: true });
});

describe("ProductForm · revizyon modu (T-006)", () => {
  it("taslak modu varsayılandır: 'Taslak Kaydet' ve olgunluk alanı", () => {
    render(<ProductForm options={OPTIONS} newProductId={PRODUCT_ID} />);
    expect(screen.getByRole("button", { name: "Taslak Kaydet" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /Olgunluk seviyesi/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "İncelemeye Gönder" })).not.toBeInTheDocument();
  });

  it("revizyonda 'Değişiklikleri kaydet' gösterir, taslak butonu yok", () => {
    renderRevision();
    expect(saveButton()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Taslak Kaydet" })).not.toBeInTheDocument();
  });

  it("partner etiketi revizyonda da kaynağa göre değişir (T-001)", async () => {
    renderRevision({ values: { ...VALUES, source: "partner_project" } });
    expect(screen.getByLabelText("Partner")).toHaveAttribute("aria-required", "true");

    await userEvent.selectOptions(screen.getByLabelText("Kaynak"), "src_a");
    expect(screen.getByLabelText("Partner (isteğe bağlı)")).not.toHaveAttribute("aria-required");
  });

  it("slug salt okunur ve açıklamalı", () => {
    renderRevision();
    const slug = screen.getByLabelText<HTMLInputElement>("Sayfa adresi (slug)");
    expect(slug).toHaveAttribute("readonly");
    expect(slug.value).toBe("yayindaki-urun");
    expect(slug).toHaveAccessibleDescription(/değiştirilemez/);
  });

  it("slug hatası notu ezmez: ikisi birlikte okunur", async () => {
    save.mockResolvedValueOnce({
      fieldErrors: { slug: "Sayfa adresi yayındaki değeriyle geçersiz." },
    });
    renderRevision();
    await userEvent.click(saveButton());
    const slug = screen.getByLabelText<HTMLInputElement>("Sayfa adresi (slug)");
    expect(
      await screen.findByText("Sayfa adresi yayındaki değeriyle geçersiz."),
    ).toBeInTheDocument();
    expect(slug).toHaveAttribute("aria-describedby", "slug-error slug-readonly-hint");
    expect(slug).toHaveAttribute("aria-invalid", "true");
    expect(slug).toHaveAccessibleDescription(/geçersiz.*değiştirilemez/);
  });

  it("olgunluk seviyesi formda yok", () => {
    const { container } = renderRevision();
    expect(screen.queryByRole("group", { name: /Olgunluk seviyesi/ })).not.toBeInTheDocument();
    expect(container.querySelector('[name="maturity"]')).toBeNull();
  });

  it("açık revizyon yokken boş sürümle saveRevision'a gönderir", async () => {
    renderRevision();
    await userEvent.clear(screen.getByLabelText("Ad (3–60 karakter)"));
    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "Yeni Ad");
    await userEvent.click(saveButton());

    expect(saveDraft).not.toHaveBeenCalled();
    const fd = save.mock.calls[0][1];
    expect(fd.get("product_id")).toBe(PRODUCT_ID);
    expect(fd.get("revision_updated_at")).toBe("");
    expect(fd.get("name")).toBe("Yeni Ad");
    expect(fd.has("updated_at")).toBe(false);
  });

  it("kayıttan dönen sürümü sonraki kayda taşır", async () => {
    renderRevision();
    await userEvent.click(saveButton());
    expect(await screen.findByText(/Değişiklikler kaydedildi/)).toBeInTheDocument();
    await userEvent.click(saveButton());
    expect(save.mock.calls[1][1].get("revision_updated_at")).toBe(V2);
  });

  it("hata yanıtı bilinen revizyon sürümünü silmez", async () => {
    renderRevision({ current: { id: REVISION_ID, updated_at: V1, hasChanges: true } });
    save.mockResolvedValueOnce({ error: "Çakışma." });
    await userEvent.click(saveButton());
    expect(await screen.findByText("Çakışma.")).toBeInTheDocument();
    await userEvent.click(saveButton());
    expect(save.mock.calls[1][1].get("revision_updated_at")).toBe(V1);
  });

  it("değişiklik sonrası çıkışta uyarır, başarılı kayıttan sonra uyarmaz", async () => {
    renderRevision();
    expect(unloadPrevented()).toBe(false);
    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "x");
    expect(unloadPrevented()).toBe(true);
    await userEvent.click(saveButton());
    await screen.findByText(/Değişiklikler kaydedildi/);
    expect(unloadPrevented()).toBe(false);
  });

  it("kayıt beklerken yapılan düzenleme kaydedilmiş sayılmaz; sürüm yine güncellenir", async () => {
    let finish: (state: RevisionActionState) => void = () => {};
    save.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    renderRevision({ current: { id: REVISION_ID, updated_at: V1, hasChanges: true } });
    const name = screen.getByLabelText("Ad (3–60 karakter)");
    await userEvent.type(name, "x");
    await userEvent.click(saveButton());
    await screen.findByRole("button", { name: "Kaydediliyor…" });

    await userEvent.type(name, "y");
    finish({ success: true, revision: { id: REVISION_ID, updated_at: V2 }, hasChanges: true });
    await screen.findByRole("button", { name: "Değişiklikleri kaydet" });

    expect(unloadPrevented()).toBe(true);
    expect(screen.queryByText(/Değişiklikler kaydedildi/)).not.toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(submitButton()).toHaveAccessibleDescription(/Kaydedilmemiş/);
    // Sonraki koşullu kayıt son başarılı yanıtın sürümüyle gider.
    await userEvent.click(saveButton());
    await screen.findByText(/Değişiklikler kaydedildi/);
    expect(save.mock.calls[1][1].get("revision_updated_at")).toBe(V2);
    expect(unloadPrevented()).toBe(false);
  });

  describe("kayıtta bağlantı hatası (AC-1.1.5-06)", () => {
    let online: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    });
    afterEach(() => online.mockRestore());

    it("çevrimdışıyken sunucuya gitmez; mesaj gösterir, yazılanlar ve çıkış uyarısı korunur", async () => {
      online.mockReturnValue(false);
      renderRevision({ current: { id: REVISION_ID, updated_at: V1, hasChanges: true } });
      const name = screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");
      await userEvent.type(name, "x");
      await userEvent.click(saveButton());

      expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_REVISION_MESSAGES.network);
      expect(save).not.toHaveBeenCalled();
      expect(name.value).toBe("Yayındaki Ürünx");
      expect(unloadPrevented()).toBe(true);
      expect(saveButton()).toBeEnabled();
    });

    it("istek ağda düşerse bağlantı mesajı gösterir; sonraki kayıt bilinen sürümle gider", async () => {
      save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      renderRevision({ current: { id: REVISION_ID, updated_at: V1, hasChanges: true } });
      await userEvent.click(saveButton());

      expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_REVISION_MESSAGES.network);
      await userEvent.click(saveButton());
      expect(save.mock.calls[1][1].get("revision_updated_at")).toBe(V1);
    });

    it("beklenmeyen hatada genel mesaj gösterir", async () => {
      save.mockRejectedValueOnce(new Error("beklenmeyen"));
      renderRevision();
      await userEvent.click(saveButton());

      expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_REVISION_MESSAGES.unexpected);
    });
  });

  describe("İncelemeye Gönder", () => {
    it("açık revizyon yokken pasif", () => {
      renderRevision();
      expect(submitButton()).toBeDisabled();
      expect(submitButton()).toHaveAccessibleDescription(/kayıtlı bir değişiklik yok/);
    });

    it("değişikliksiz taslak revizyonda pasif", () => {
      renderRevision({ current: { id: REVISION_ID, updated_at: V1, hasChanges: false } });
      expect(submitButton()).toBeDisabled();
    });

    it("kayıtlı değişiklik varsa açık; revizyon id ve sürümüyle gönderir", async () => {
      renderRevision({ current: { id: REVISION_ID, updated_at: V1, hasChanges: true } });
      expect(submitButton()).toBeEnabled();
      await userEvent.click(submitButton());
      const fd = submit.mock.calls[0][1];
      expect(fd.get("product_id")).toBe(PRODUCT_ID);
      expect(fd.get("revision_id")).toBe(REVISION_ID);
      expect(fd.get("revision_updated_at")).toBe(V1);
    });

    it("kaydedilmemiş değişiklik varken pasif", async () => {
      renderRevision({ current: { id: REVISION_ID, updated_at: V1, hasChanges: true } });
      await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "x");
      expect(submitButton()).toBeDisabled();
      expect(submitButton()).toHaveAccessibleDescription(/Kaydedilmemiş/);
    });

    it("kayıttan sonra açılır ve yeni sürümü gönderir", async () => {
      renderRevision();
      await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "x");
      await userEvent.click(saveButton());
      await screen.findByText(/Değişiklikler kaydedildi/);
      expect(submitButton()).toBeEnabled();
      await userEvent.click(submitButton());
      expect(submit.mock.calls[0][1].get("revision_updated_at")).toBe(V2);
    });

    it("sunucu hatasını gösterir", async () => {
      submit.mockResolvedValue({ error: "Gönderilmedi; sayfayı yenileyin." });
      renderRevision({ current: { id: REVISION_ID, updated_at: V1, hasChanges: true } });
      await userEvent.click(submitButton());
      expect(await screen.findByText("Gönderilmedi; sayfayı yenileyin.")).toBeInTheDocument();
    });
  });

  describe("incelemede (kilitli)", () => {
    it("alanlar kilitli, kaydet ve gönder butonları yok", () => {
      renderRevision({ locked: true });
      expect(screen.getByLabelText("Ad (3–60 karakter)")).toBeDisabled();
      expect(screen.getByRole("combobox", { name: "Kategori" })).toBeDisabled();
      expect(screen.getByRole("checkbox", { name: "T1" })).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "Değişiklikleri kaydet" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "İncelemeye Gönder" })).not.toBeInTheDocument();
    });

    it("kilitli formda değerler görünür", () => {
      const { container } = renderRevision({ locked: true });
      const form = container.querySelector("form")!;
      expect(within(form).getByDisplayValue("Yayındaki Ürün")).toBeInTheDocument();
    });
  });
});
