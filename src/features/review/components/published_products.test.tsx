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
});
