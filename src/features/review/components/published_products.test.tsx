import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { formatDate } from "@/shared/format";
import { formatDateTime } from "../republish/format";
import type { PublishedProduct } from "../types";

const {
  list_published_products,
  listManagedProducts,
  archive_product,
  archiveManagedProductAction,
} = vi.hoisted(() => ({
  list_published_products: vi.fn(),
  listManagedProducts: vi.fn(),
  archive_product: vi.fn(async () => ({ success: true })),
  archiveManagedProductAction: vi.fn(async () => ({ success: true })),
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("../queries", () => ({ list_published_products }));
vi.mock("../past-products/queries", () => ({ listManagedProducts }));
vi.mock("../actions", () => ({ archive_product, unpublish_product: vi.fn() }));
vi.mock("../past-products/actions", () => ({ archiveManagedProductAction }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

const { PublishedProducts } = await import("./published_products");

const PRODUCT: PublishedProduct = {
  id: "00000000-0000-4000-8000-000000000026",
  name: "Örnek Ürün",
  slug: "ornek-urun",
  updated_at: "2026-12-08T10:00:00.123456+00:00",
  published_at: "2026-11-01T08:00:00+00:00",
  maturity: "live",
  has_pending_revision: false,
  is_own_team: false,
  last_published_at: "2026-12-08T12:30:00+00:00",
};

beforeEach(() => {
  vi.clearAllMocks();
  listManagedProducts.mockResolvedValue({ ok: true, data: [] });
});

describe("PublishedProducts", () => {
  it("ilk yayın tarihini ve güncel yayın tarih-saatini ayrı gösterir (AC-2.5.3-02)", async () => {
    list_published_products.mockResolvedValue({ ok: true, data: [PRODUCT] });
    render(await PublishedProducts());

    expect(screen.getByText(formatDate(PRODUCT.published_at!))).toHaveAttribute(
      "datetime",
      PRODUCT.published_at,
    );
    expect(screen.getByText(formatDateTime(PRODUCT.last_published_at!))).toHaveAttribute(
      "datetime",
      PRODUCT.last_published_at,
    );
    expect(screen.getByText(/İlk yayın/)).toBeInTheDocument();
    expect(screen.getByText(/Son yayın/)).toBeInTheDocument();
  });

  it("son yayın kaydı yoksa yalnızca ilk yayın görünür", async () => {
    list_published_products.mockResolvedValue({
      ok: true,
      data: [{ ...PRODUCT, last_published_at: null }],
    });
    render(await PublishedProducts());

    expect(screen.getByText(/İlk yayın/)).toBeInTheDocument();
    expect(screen.queryByText(/Son yayın/)).toBeNull();
  });

  it("kendi ekibinin ürünü: rozet, iki düğme aria-disabled + açıklama (PO 10 Ara)", async () => {
    const OWN = "Kendi ekibinizin ürünü için karar veremezsiniz";
    list_published_products.mockResolvedValue({
      ok: true,
      data: [
        PRODUCT,
        { ...PRODUCT, id: "00000000-0000-4000-8000-000000000027", is_own_team: true },
      ],
    });
    render(await PublishedProducts());

    expect(screen.getAllByText("Kendi ekibiniz")).toHaveLength(1);
    const note = screen.getByText(OWN);
    const unpublish = screen.getAllByRole("button", { name: "Yayından Kaldır" });
    const archive = screen.getAllByRole("button", { name: "Arşivle" });
    // İlk kart: düğmeler değişmez.
    expect(unpublish[0]).not.toHaveAttribute("aria-disabled");
    expect(archive[0]).not.toHaveAttribute("aria-disabled");
    for (const button of [unpublish[1], archive[1]]) {
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).toHaveAttribute("title", OWN);
      expect(button).toHaveAttribute("aria-describedby", note.id);
    }
  });

  it("E6 kapsamındaki üründe Arşivle gerekçe ister, normal üründe gerekçesiz kalır (T-087)", async () => {
    const MANAGED_ID = "00000000-0000-4000-8000-000000000099";
    list_published_products.mockResolvedValue({
      ok: true,
      data: [
        PRODUCT,
        {
          ...PRODUCT,
          id: MANAGED_ID,
          name: "Geçmiş Dönem Ürünü",
          slug: "gecmis-donem-urunu",
        },
      ],
    });
    listManagedProducts.mockResolvedValue({
      ok: true,
      data: [{ id: MANAGED_ID }],
    });

    const user = userEvent.setup();
    render(await PublishedProducts());

    const archiveButtons = screen.getAllByRole("button", { name: "Arşivle" });
    expect(archiveButtons).toHaveLength(2);

    // Normal ürün: gerekçesiz arşivleme penceresi
    await user.click(archiveButtons[0]!);
    const normalDialog = screen.getByRole("dialog", { name: "Ürünü arşivle" });
    expect(within(normalDialog).queryByRole("textbox", { name: "Gerekçe" })).toBeNull();
    await user.click(within(normalDialog).getByRole("button", { name: "Arşivle" }));
    expect(archive_product).toHaveBeenCalledWith(PRODUCT.id, PRODUCT.updated_at, {}, undefined);

    // E6 kapsamındaki ürün: en az 20 karakter gerekçeli arşivleme penceresi
    const remainingArchiveButtons = screen.getAllByRole("button", { name: "Arşivle" });
    await user.click(remainingArchiveButtons[0]!);
    const managedDialog = screen.getByRole("dialog", { name: "Ürünü arşivle" });
    const reasonBox = within(managedDialog).getByRole("textbox", { name: "Gerekçe" });
    const confirmButton = within(managedDialog).getByRole("button", { name: "Arşivle" });
    expect(confirmButton).toBeDisabled();

    await user.type(reasonBox, "Yirmi karakterden uzun arşivleme gerekçesi");
    expect(confirmButton).toBeEnabled();
    await user.click(confirmButton);
    expect(archiveManagedProductAction).toHaveBeenCalledWith(
      MANAGED_ID,
      PRODUCT.updated_at,
      {},
      "Yirmi karakterden uzun arşivleme gerekçesi",
    );
  });

  it("listManagedProducts hata verince Arşivle pasif kalır ve uyarı gösterir, Yayından Kaldır çalışır (T-087)", async () => {
    list_published_products.mockResolvedValue({ ok: true, data: [PRODUCT] });
    listManagedProducts.mockResolvedValue({
      ok: false,
      error: "Yönetilen ürünler okunamadı.",
    });

    const user = userEvent.setup();
    render(await PublishedProducts());

    expect(
      screen.getByText("Ürün kapsamı okunamadı, sayfayı yenileyip tekrar dene."),
    ).toBeInTheDocument();

    const archiveButton = screen.getByRole("button", { name: "Arşivle" });
    expect(archiveButton).toBeDisabled();
    expect(screen.queryByRole("dialog", { name: "Ürünü arşivle" })).toBeNull();

    const unpublishButton = screen.getByRole("button", { name: "Yayından Kaldır" });
    expect(unpublishButton).toBeEnabled();
    await user.click(unpublishButton);
    expect(screen.getByRole("dialog", { name: "Ürünü yayından kaldır" })).toBeInTheDocument();
  });
});

describe("PublishedProducts · arama ve Diğer (CU-z8r3fee69f)", () => {
  const many = (count: number): PublishedProduct[] =>
    Array.from({ length: count }, (_, index) => ({
      ...PRODUCT,
      id: `00000000-0000-4000-8000-0000000001${String(index).padStart(2, "0")}`,
      name: `Ürün ${index + 1}`,
    }));

  it("ilk 5 ürünü gösterir, kalanı Diğer (N) ile açar; başlıkta sayaç var", async () => {
    list_published_products.mockResolvedValue({ ok: true, data: many(8) });
    render(await PublishedProducts());

    expect(screen.getByRole("heading", { name: "Yayındaki ürünler (8)" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /^Ürün \d$/ })).toHaveLength(5);
    await userEvent.click(screen.getByRole("button", { name: "3 ürün daha göster" }));
    expect(screen.getAllByRole("link", { name: /^Ürün \d$/ })).toHaveLength(8);
    expect(screen.queryByRole("button", { name: /daha göster/ })).toBeNull();
  });

  it("5 ürün ya da azında Diğer düğmesi yok", async () => {
    list_published_products.mockResolvedValue({ ok: true, data: many(5) });
    render(await PublishedProducts());
    expect(screen.queryByRole("button", { name: /daha göster/ })).toBeNull();
  });

  it("q sorguya gider, kutuda görünür, başlıkta sonuç sayısı yazar", async () => {
    list_published_products.mockResolvedValue({ ok: true, data: many(2) });
    render(await PublishedProducts({ q: "ıstanbul", aq: "x" }));

    expect(list_published_products).toHaveBeenCalledWith("ıstanbul");
    expect(screen.getByRole("searchbox", { name: "Yayındaki ürünlerde ara" })).toHaveValue(
      "ıstanbul",
    );
    expect(
      screen.getByRole("heading", { name: "Yayındaki ürünler (2 sonuç)" }),
    ).toBeInTheDocument();
    // Arşiv aramasi korunur.
    expect(document.querySelector('input[type="hidden"][name="aq"]')).toHaveValue("x");
  });

  it("sonuç yoksa mesaj ve Temizle bağlantısı çıkar", async () => {
    list_published_products.mockResolvedValue({ ok: true, data: [] });
    render(await PublishedProducts({ q: "yok" }));

    expect(screen.getByText("“yok” için sonuç bulunamadı.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Temizle" })).toBeInTheDocument();
  });

  it("arama yokken boş liste eski mesajı verir", async () => {
    list_published_products.mockResolvedValue({ ok: true, data: [] });
    render(await PublishedProducts());
    expect(screen.getByText("Yayında ürün yok.")).toBeInTheDocument();
  });
});
