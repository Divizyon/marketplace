import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatDate } from "@/shared/format";
import { formatDateTime } from "../republish/format";
import type { PublishedProduct } from "../types";

const { list_published_products } = vi.hoisted(() => ({ list_published_products: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("../queries", () => ({ list_published_products }));
vi.mock("../actions", () => ({ archive_product: vi.fn(), unpublish_product: vi.fn() }));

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

beforeEach(() => vi.clearAllMocks());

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
});
