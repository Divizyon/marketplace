import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));

const listProductFormOptions = vi.fn();
const hasLiveEligibleLink = vi.fn();
vi.mock("../queries", () => ({
  listProductFormOptions: () => listProductFormOptions(),
  hasLiveEligibleLink: (id: string) => hasLiveEligibleLink(id),
}));

const getPublishedRevisionValues = vi.fn();
const getOpenRevision = vi.fn();
const getLatestRejectedRevision = vi.fn();
vi.mock("../revision-queries", () => ({
  getPublishedRevisionValues: (id: string) => getPublishedRevisionValues(id),
  getOpenRevision: (id: string) => getOpenRevision(id),
  getLatestRejectedRevision: (id: string) => getLatestRejectedRevision(id),
}));

vi.mock("../revision-actions", () => ({
  saveRevision: vi.fn(),
  submitRevision: vi.fn(),
  withdrawRevision: vi.fn(),
  setPublishedMaturity: vi.fn(),
}));
vi.mock("../actions", () => ({ saveDraft: vi.fn() }));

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
  },
};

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
  render(await PublishedProductEditor({ productId: PRODUCT_ID }));
}

beforeEach(() => {
  vi.clearAllMocks();
  listProductFormOptions.mockResolvedValue({ ok: true, data: OPTIONS });
  hasLiveEligibleLink.mockResolvedValue({ ok: true, data: false });
  getPublishedRevisionValues.mockResolvedValue({
    ok: true,
    data: { kind: "found", product: PUBLISHED },
  });
  getOpenRevision.mockResolvedValue({ ok: true, data: null });
  getLatestRejectedRevision.mockResolvedValue({ ok: true, data: null });
});

const nameInput = () => screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");

describe("PublishedProductEditor", () => {
  it("açık revizyon yoksa form yayındaki değerlerle açılır", async () => {
    await renderEditor();
    expect(screen.getByText("Yayında", { selector: "span.badge" })).toBeInTheDocument();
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
    expect(screen.getByText("Güncelleme incelemede", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Güncelleme incelemede" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Geri çek" })).toBeInTheDocument();
    expect(nameInput()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Değişiklikleri kaydet" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "İncelemeye Gönder" })).not.toBeInTheDocument();
  });

  it("açık revizyon yokken son ret gerekçesi gösterilir", async () => {
    getLatestRejectedRevision.mockResolvedValue({
      ok: true,
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        rejection_reason: "Özet yetersiz.",
        rejected_fields: ["summary"],
        decided_at: V1,
      },
    });
    await renderEditor();
    expect(screen.getByRole("heading", { name: "Güncelleme geri çevrildi" })).toBeInTheDocument();
    expect(screen.getByText("Özet yetersiz.")).toBeInTheDocument();
  });

  it("olgunluk formda değil, ayrı kontrolde; ekip sayfasına bağlantı", async () => {
    await renderEditor();
    expect(screen.getAllByRole("group", { name: /Olgunluk seviyesi/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Olgunluğu kaydet" })).toBeInTheDocument();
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
