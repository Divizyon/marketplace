import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ArchivedProduct } from "../types";

const { list_archived_products, count_archived_products } = vi.hoisted(() => ({
  list_archived_products: vi.fn(),
  count_archived_products: vi.fn(),
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("../queries", () => ({
  list_archived_products,
  count_archived_products,
  PUBLISHED_PAGE_SIZE: 5,
}));
vi.mock("../past-products/queries", () => ({ listManagedProducts: vi.fn() }));
vi.mock("../actions", () => ({ unarchive_product: vi.fn() }));
vi.mock("../past-products/actions", () => ({ archiveManagedProductAction: vi.fn() }));

const { ArchivedProducts } = await import("./archived_products");

const OWN = "Kendi ekibinizin ürünü için karar veremezsiniz";
const PRODUCT: ArchivedProduct = {
  id: "00000000-0000-4000-8000-000000000031",
  name: "Arşivdeki Ürün",
  slug: "arsivdeki-urun",
  updated_at: "2026-12-08T10:00:00.123456+00:00",
  published_at: "2026-11-01T08:00:00+00:00",
  maturity: "discontinued",
  is_own_team: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  count_archived_products.mockResolvedValue(null);
});

describe("ArchivedProducts", () => {
  it('başka ekibin ürününde "Yayına Al" etkin, rozet ve açıklama yok', async () => {
    list_archived_products.mockResolvedValue({ ok: true, data: [PRODUCT] });
    render(await ArchivedProducts());

    expect(screen.getByRole("button", { name: "Yayına Al" })).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByText("Kendi ekibiniz")).toBeNull();
    expect(screen.queryByText(OWN)).toBeNull();
  });

  it('kendi ekibinin ürünü: rozet, "Yayına Al" aria-disabled + açıklama (PO 10 Ara)', async () => {
    list_archived_products.mockResolvedValue({
      ok: true,
      data: [{ ...PRODUCT, is_own_team: true }],
    });
    render(await ArchivedProducts());

    const button = screen.getByRole("button", { name: "Yayına Al" });
    const note = screen.getByText(OWN);
    expect(screen.getByText("Kendi ekibiniz")).toHaveAttribute("title", OWN);
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAttribute("title", OWN);
    expect(button).toHaveAttribute("aria-describedby", note.id);
  });

  it("liste okunamazsa hata gösterilir", async () => {
    list_archived_products.mockResolvedValue({
      ok: false,
      error: "Arşivlenmiş ürünler şu an yüklenemiyor.",
    });
    render(await ArchivedProducts());
    expect(screen.getByText("Arşivlenmiş ürünler şu an yüklenemiyor.")).toBeInTheDocument();
  });
});

describe("ArchivedProducts · arama ve sayfalama (CU-z8r3fee69f)", () => {
  const many = (count: number): ArchivedProduct[] =>
    Array.from({ length: count }, (_, index) => ({
      ...PRODUCT,
      id: `00000000-0000-4000-8000-0000000002${String(index).padStart(2, "0")}`,
      name: `Arşiv ${index + 1}`,
    }));

  it("sayfa başına 5 ürün: arşiv sayfası ap ile istenir, Sonraki bağlantısı yayındaki sayfayı korur", async () => {
    list_archived_products.mockResolvedValue({ ok: true, data: many(5) });
    count_archived_products.mockResolvedValue(11);
    render(await ArchivedProducts({ p: 3, ap: 2 }));

    expect(list_archived_products).toHaveBeenCalledWith("", 2);
    expect(screen.getByRole("heading", { name: "Arşivlenmiş ürünler (11)" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Yayına Al" })).toHaveLength(5);
    expect(screen.getByText("Sayfa 2 / 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/review/published?p=3&ap=3#archived",
    );
  });

  it("kendi ekibinin ürününde pasif düğme davranışı sayfalamada da korunur", async () => {
    list_archived_products.mockResolvedValue({
      ok: true,
      data: [{ ...PRODUCT, id: "x-own", name: "Kendi", is_own_team: true }],
    });
    render(await ArchivedProducts());
    expect(screen.getByRole("button", { name: "Yayına Al" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("aq arşiv sorgusuna gider; q yayındaki aramayı korumak için gizli alan olur", async () => {
    list_archived_products.mockResolvedValue({ ok: true, data: [PRODUCT] });
    render(await ArchivedProducts({ q: "a", aq: "ISTANBUL" }));

    expect(list_archived_products).toHaveBeenCalledWith("ISTANBUL", 1);
    expect(screen.getByRole("searchbox", { name: "Arşivde ara" })).toHaveValue("ISTANBUL");
    expect(
      screen.getByRole("heading", { name: "Arşivlenmiş ürünler (1 sonuç)" }),
    ).toBeInTheDocument();
    expect(document.querySelector('input[type="hidden"][name="q"]')).toHaveValue("a");
  });

  it("sonuç yoksa mesaj, arama yokken eski mesaj", async () => {
    list_archived_products.mockResolvedValue({ ok: true, data: [] });
    const { unmount } = render(await ArchivedProducts({ aq: "yok" }));
    expect(screen.getByText("“yok” için sonuç bulunamadı.")).toBeInTheDocument();
    unmount();
    render(await ArchivedProducts());
    expect(screen.getByText("Arşivde ürün yok.")).toBeInTheDocument();
  });
});
