import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));

const listProductFormOptions = vi.fn();
const hasLiveEligibleLink = vi.fn();
const getProductPeriod = vi.fn();
vi.mock("../queries", () => ({
  listProductFormOptions: () => listProductFormOptions(),
  hasLiveEligibleLink: (id: string) => hasLiveEligibleLink(id),
  getProductPeriod: (id: string) => getProductPeriod(id),
}));

const getPublishedRevisionValues = vi.fn();
const getOpenRevision = vi.fn();
vi.mock("../revision-queries", () => ({
  getPublishedRevisionValues: (id: string) => getPublishedRevisionValues(id),
  getOpenRevision: (id: string) => getOpenRevision(id),
}));

const saveRevision = vi.fn();
vi.mock("../revision-actions", () => ({
  saveRevision: (...a: unknown[]) => saveRevision(...a),
  submitRevision: vi.fn(),
  withdrawRevision: vi.fn(),
  setPublishedMaturity: vi.fn(),
}));
vi.mock("../actions", () => ({ saveDraft: vi.fn() }));

// İmzalı URL: listedeki anahtarlar ekran modeline çevrilir (kimlik = storage_key).
const listRevisionImageViews = vi.fn(
  async (images: { storage_key: string; kind: string; position: number }[]) =>
    images.map((i) => ({
      id: i.storage_key,
      kind: i.kind,
      position: i.position,
      url: `https://imza.test/${i.storage_key}`,
    })),
);
vi.mock("../image-queries", () => ({
  listRevisionImageViews: (images: never) => listRevisionImageViews(images),
}));

const removeRevisionImageAction = vi.fn();
const reorderRevisionGalleryAction = vi.fn();
vi.mock("../revision-image-actions", () => ({
  removeRevisionImageAction: (...a: unknown[]) => removeRevisionImageAction(...a),
  reorderRevisionGalleryAction: (...a: unknown[]) => reorderRevisionGalleryAction(...a),
}));
vi.mock("../image-actions", () => ({ deleteProductImage: vi.fn(), reorderGallery: vi.fn() }));

const { PublishedProductEditor } = await import("./PublishedProductEditor");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
const V1 = "2026-12-05T10:00:00+00:00";

const OPTIONS = {
  categories: [{ value: "cat_a", label: "Kategori A" }],
  platforms: [{ value: "plat_a", label: "Platform A" }],
  sources: [{ value: "src_a", label: "Kaynak A" }],
  partners: [],
  technologies: [
    { value: "t1", label: "T1" },
    { value: "t2", label: "T2" },
  ],
  maturity_levels: [
    { value: "beta", label: "Beta", description: null },
    { value: "live", label: "Yayında", description: null },
  ],
};

const PUBLISHED = {
  id: PRODUCT_ID,
  status: "published",
  updated_at: "2026-12-05T09:00:00.000000+00:00",
  slug: "yayindaki-urun",
  maturity: "beta",
  values: {
    name: "Yayındaki Ürün",
    summary: "Yayındaki özet",
    description: "Yayındaki açıklama",
    category: "cat_a",
    platform: "plat_a",
    source: "src_a",
    partner_id: null,
    support_email: null,
    video_url: null,
    technologies: ["t1"],

    images: [
      {
        storage_key: `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000a.webp`,
        kind: "cover",
        position: 0,
      },
      {
        storage_key: `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000b.webp`,
        kind: "gallery",
        position: 1,
      },
    ],
  },
};

const NEW_COVER = `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000c.webp`;

const DRAFT = {
  id: REVISION_ID,
  product_id: PRODUCT_ID,
  status: "draft",
  changes: { name: "Taslaktaki Ad", technologies: ["t2"] },
  changed_fields: ["name", "technologies"],
  submitted_at: null,
  updated_at: V1,
};

async function renderEditor() {
  return render(await PublishedProductEditor({ productId: PRODUCT_ID }));
}

const V2 = "2026-12-05T10:05:00+00:00";
const revisionVersion = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input[name="revision_updated_at"]')?.value;

beforeEach(() => {
  vi.clearAllMocks();
  listProductFormOptions.mockResolvedValue({ ok: true, data: OPTIONS });
  hasLiveEligibleLink.mockResolvedValue({ ok: true, data: false });
  getProductPeriod.mockResolvedValue({ kind: "assigned", name: "2026 Güz" });
  getPublishedRevisionValues.mockResolvedValue({
    ok: true,
    data: { kind: "found", product: PUBLISHED },
  });
  getOpenRevision.mockResolvedValue({ ok: true, data: null });
  saveRevision.mockResolvedValue({
    success: true,
    revision: { id: REVISION_ID, updated_at: V2 },
    hasChanges: true,
  });
});

const nameInput = () => screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");

describe("PublishedProductEditor", () => {
  it("açık revizyon yoksa form yayındaki değerlerle açılır", async () => {
    await renderEditor();
    expect(nameInput().value).toBe("Yayındaki Ürün");
    expect(screen.getByRole("checkbox", { name: "T1" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Değişiklikleri kaydet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "İncelemeye Gönder" })).toBeDisabled();
  });

  it("taslak revizyon varsa form changes ile dolu açılır, gönderilebilir", async () => {
    getOpenRevision.mockResolvedValue({ ok: true, data: DRAFT });
    await renderEditor();
    expect(nameInput().value).toBe("Taslaktaki Ad");
    expect(screen.getByRole("checkbox", { name: "T2" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "T1" })).not.toBeChecked();
    expect(screen.getByLabelText<HTMLInputElement>("Özet (20–120 karakter)").value).toBe(
      "Yayındaki özet",
    );
    expect(screen.getByRole("button", { name: "İncelemeye Gönder" })).toBeEnabled();
  });

  it("incelemede: form kilitli, bilgi ve 'Geri çek'", async () => {
    getOpenRevision.mockResolvedValue({ ok: true, data: { ...DRAFT, status: "pending" } });
    await renderEditor();
    expect(screen.getByRole("heading", { name: "Güncelleme incelemede" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Geri çek" })).toBeInTheDocument();
    expect(nameInput()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Değişiklikleri kaydet" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "İncelemeye Gönder" })).not.toBeInTheDocument();
  });

  describe("durum geçişlerinde form (key)", () => {
    const rerenderEditor = async (rerender: (ui: React.ReactElement) => void) =>
      rerender(await PublishedProductEditor({ productId: PRODUCT_ID }));

    it("ilk kayıt formu yeniden kurmaz: başarı mesajı ve yeni sürüm kalır", async () => {
      const { container, rerender } = await renderEditor();
      await userEvent.click(screen.getByRole("button", { name: "Değişiklikleri kaydet" }));
      expect(await screen.findByText(/Değişiklikler kaydedildi\./)).toBeInTheDocument();

      // Sayfa yeniden çizilirse (açık taslak artık var) key "edit" kalır.
      getOpenRevision.mockResolvedValue({ ok: true, data: { ...DRAFT, updated_at: V2 } });
      await rerenderEditor(rerender);
      expect(screen.getByText(/Değişiklikler kaydedildi\./)).toBeInTheDocument();
      expect(revisionVersion(container)).toBe(V2);
    });

    it("gönderim (draft → pending): kilitli görünüm, eski başarı mesajı yok", async () => {
      getOpenRevision.mockResolvedValue({ ok: true, data: DRAFT });
      const { rerender } = await renderEditor();
      await userEvent.click(screen.getByRole("button", { name: "Değişiklikleri kaydet" }));
      expect(await screen.findByText(/Değişiklikler kaydedildi\./)).toBeInTheDocument();

      getOpenRevision.mockResolvedValue({ ok: true, data: { ...DRAFT, status: "pending" } });
      await rerenderEditor(rerender);
      expect(nameInput()).toBeDisabled();
      expect(screen.getByRole("button", { name: "Geri çek" })).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Değişiklikleri kaydet" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/Değişiklikler kaydedildi\./)).not.toBeInTheDocument();
    });

    it("geri çekme (pending → yok): yayındaki değerler, eski mesaj ve sürüm kalmaz", async () => {
      // Taslakta kaydet → başarı mesajı ve V2; sonra gönderim ve geri çekme.
      getOpenRevision.mockResolvedValue({ ok: true, data: DRAFT });
      const { container, rerender } = await renderEditor();
      await userEvent.click(screen.getByRole("button", { name: "Değişiklikleri kaydet" }));
      expect(await screen.findByText(/Değişiklikler kaydedildi\./)).toBeInTheDocument();
      expect(revisionVersion(container)).toBe(V2);

      getOpenRevision.mockResolvedValue({
        ok: true,
        data: { ...DRAFT, status: "pending", updated_at: V2 },
      });
      await rerenderEditor(rerender);

      getOpenRevision.mockResolvedValue({ ok: true, data: null });
      await rerenderEditor(rerender);
      expect(nameInput()).toBeEnabled();
      expect(nameInput().value).toBe("Yayındaki Ürün");
      expect(screen.getByRole("checkbox", { name: "T1" })).toBeChecked();
      expect(screen.queryByText(/Değişiklikler kaydedildi\./)).not.toBeInTheDocument();
      expect(screen.queryByText(/Güncelleme son kaydedildi/)).not.toBeInTheDocument();
      expect(revisionVersion(container)).toBe("");
      expect(screen.getByRole("button", { name: "İncelemeye Gönder" })).toBeDisabled();
    });
  });

  describe("görseller (T-008 · AC-1.2.1-07)", () => {
    it("açık revizyon yoksa yayındaki görseller düzenlenir", async () => {
      await renderEditor();
      expect(listRevisionImageViews).toHaveBeenCalledWith(PUBLISHED.values.images);
      expect(screen.getByRole("img", { name: "Kapak görseli" })).toHaveAttribute(
        "src",
        `https://imza.test/${PUBLISHED.values.images[0].storage_key}`,
      );
      expect(screen.getByRole("button", { name: "Kapağı sil" })).toBeEnabled();
    });

    it("taslak revizyonda önerilen liste gösterilir, yayındaki değil", async () => {
      const proposed = [
        { storage_key: NEW_COVER, kind: "cover", position: 0 },
        PUBLISHED.values.images[1],
      ];
      getOpenRevision.mockResolvedValue({
        ok: true,
        data: { ...DRAFT, changes: { images: proposed }, changed_fields: ["images"] },
      });
      await renderEditor();
      expect(listRevisionImageViews).toHaveBeenCalledWith(proposed);
      expect(screen.getByRole("img", { name: "Kapak görseli" })).toHaveAttribute(
        "src",
        `https://imza.test/${NEW_COVER}`,
      );
    });

    it("görsel işlemi revizyonun sürümüyle yapılır; yeni sürümü form da kullanır", async () => {
      getOpenRevision.mockResolvedValue({ ok: true, data: DRAFT });
      removeRevisionImageAction.mockResolvedValue({
        ok: true,
        revision: { id: REVISION_ID, updated_at: V2, hasChanges: true },
        images: [],
      });
      const { container } = await renderEditor();

      await userEvent.click(screen.getByRole("button", { name: "Kapağı sil" }));

      expect(removeRevisionImageAction).toHaveBeenCalledWith(
        PRODUCT_ID,
        V1,
        PUBLISHED.values.images[0].storage_key,
      );
      expect(await screen.findByLabelText("Kapak görseli seç")).toBeInTheDocument();
      // Form ve "İncelemeye Gönder" yeni sürümü bilir (sahte çakışma yok).
      for (const input of container.querySelectorAll<HTMLInputElement>(
        'input[name="revision_updated_at"]',
      )) {
        expect(input.value).toBe(V2);
      }
    });

    it("görsel işlemi çakışırsa sürüm değişmez, hata gösterilir", async () => {
      getOpenRevision.mockResolvedValue({ ok: true, data: DRAFT });
      removeRevisionImageAction.mockResolvedValue({ ok: false, error: "Çakışma mesajı" });
      const { container } = await renderEditor();

      await userEvent.click(screen.getByRole("button", { name: "Kapağı sil" }));

      expect(await screen.findByText("Çakışma mesajı")).toBeInTheDocument();
      expect(revisionVersion(container)).toBe(V1);
      expect(screen.getByRole("img", { name: "Kapak görseli" })).toBeInTheDocument();
    });

    it("incelemede görseller yalnızca gösterilir", async () => {
      getOpenRevision.mockResolvedValue({ ok: true, data: { ...DRAFT, status: "pending" } });
      await renderEditor();
      expect(screen.getByRole("img", { name: "Kapak görseli" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Kapağı sil" })).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Galeri görseli ekle")).not.toBeInTheDocument();
    });
  });

  it("dönem salt okunur alanda yayındaki ürünün döneminden gelir (T-092)", async () => {
    await renderEditor();
    expect(getProductPeriod).toHaveBeenCalledWith(PRODUCT_ID);
    const field = screen.getByLabelText("Dönem");
    expect(field).toHaveValue("2026 Güz");
    expect(field).toHaveAttribute("readonly");
  });

  it("olgunluk formda değil, ayrı kontrolde; ekip sayfasına bağlantı", async () => {
    await renderEditor();
    expect(screen.getAllByRole("group", { name: /Olgunluk seviyesi/ })).toHaveLength(1);
    const maturitySave = screen.getByRole("button", { name: "Olgunluğu kaydet" });
    // Olgunluk kaydı ürünün sürümüne koşullu (Ö-2): ürünün updated_at'i formda taşınır.
    const maturityForm = maturitySave.closest("form");
    expect(maturityForm?.querySelector('input[name="product_updated_at"]')).toHaveValue(
      PUBLISHED.updated_at,
    );
    expect(screen.getByRole("link", { name: "Ürün ekibini yönet" })).toHaveAttribute(
      "href",
      `/products/${PRODUCT_ID}/team`,
    );
    expect(
      screen.getByText(/Ekip değişiklikleri incelemeye gitmez, hemen yansır/),
    ).toBeInTheDocument();
  });

  it("okuma hatası mesaj olarak gösterilir; bulunamayan ürün 404", async () => {
    getOpenRevision.mockResolvedValue({
      ok: false,
      error: "Ürünün güncellemesi şu an yüklenemiyor.",
    });
    await renderEditor();
    expect(screen.getByText("Ürünün güncellemesi şu an yüklenemiyor.")).toBeInTheDocument();

    getPublishedRevisionValues.mockResolvedValue({ ok: true, data: { kind: "not_found" } });
    await expect(PublishedProductEditor({ productId: PRODUCT_ID })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });
});
