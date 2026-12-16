import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ArchivedProduct } from "../types";

const { list_archived_products } = vi.hoisted(() => ({ list_archived_products: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("../queries", () => ({ list_archived_products }));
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

beforeEach(() => vi.clearAllMocks());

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
