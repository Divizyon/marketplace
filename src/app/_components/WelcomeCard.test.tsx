// @vitest-environment node
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WelcomeContent } from "./WelcomeCard";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  canViewProgramPanel: vi.fn(),
  canCreateProduct: vi.fn(),
  read_work_products: vi.fn(),
  read_product_icons: vi.fn(),
  read_waiting_queue: vi.fn(),
}));

vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/auth/permissions", () => ({
  canViewProgramPanel: mocks.canViewProgramPanel,
  canCreateProduct: mocks.canCreateProduct,
}));
vi.mock("@/features/auth/queries", () => ({
  getAccount: async () => ({ name: "Ayşe Kaya", photo_url: null }),
}));
vi.mock("@/features/product-submission/queries", () => ({
  read_work_products: mocks.read_work_products,
  read_product_icons: mocks.read_product_icons,
}));
vi.mock("@/features/review/queue-queries", () => ({
  read_waiting_queue: mocks.read_waiting_queue,
}));

async function html(node: ReactNode) {
  const stream = await renderToReadableStream(node);
  await stream.allReady;
  return new Response(stream).text();
}

const draft = {
  id: "p1",
  name: "Harita",
  slug: null,
  status: "draft",
  rejection_reason: null,
  updated_at: "2026-12-10T10:00:00Z",
  has_pending_revision: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSessionUser.mockResolvedValue({ id: "u1" });
  mocks.read_waiting_queue.mockResolvedValue(null);
  mocks.read_product_icons.mockResolvedValue(new Map());
  mocks.canCreateProduct.mockResolvedValue(true);
});

describe("Karşılama kartı (T-198)", () => {
  it("ziyaretçide çizilmez, iş sorgusu yapılmaz", async () => {
    mocks.getSessionUser.mockResolvedValue(null);
    expect(await WelcomeContent()).toBeNull();
    expect(mocks.read_waiting_queue).not.toHaveBeenCalled();
    expect(mocks.read_work_products).not.toHaveBeenCalled();
  });

  it("katılımcı: selam, durum ve satırlar; oluşturma yetkisi sorulmaz", async () => {
    mocks.read_work_products.mockResolvedValue({ ok: true, data: [draft] });
    const card = await html(await WelcomeContent());
    expect(card).toContain("Merhaba Ayşe");
    expect(card).toContain("Taslağın seni bekliyor.");
    expect(card).toContain('aria-label="Devam et: Harita"');
    expect(mocks.read_product_icons).toHaveBeenCalledWith(["p1"]);
    expect(mocks.canCreateProduct).not.toHaveBeenCalled();
  });

  it("ürünsüz ve oluşturma yetkisi olmayan: yalnız selam", async () => {
    mocks.read_work_products.mockResolvedValue({ ok: true, data: [] });
    mocks.canCreateProduct.mockResolvedValue(false);
    const card = await html(await WelcomeContent());
    expect(card).toContain("Merhaba Ayşe");
    expect(card).not.toContain("<a ");
  });

  it("Program Ekibi: kuyruk özeti; ikon yalnız gösterilen 3 ürün için istenir", async () => {
    mocks.read_waiting_queue.mockResolvedValue({
      ok: true,
      data: ["a", "b", "c", "d"].map((productId) => ({
        productId,
        name: productId,
        submittedAt: "2026-12-01T10:00:00Z",
      })),
    });
    const card = await html(await WelcomeContent());
    expect(card).toContain("4 ürün inceleme bekliyor.");
    expect(card).toContain('href="/review/a"');
    expect(mocks.read_product_icons).toHaveBeenCalledWith(["a", "b", "c"]);
    expect(mocks.read_work_products).not.toHaveBeenCalled();
  });

  it("veri okunamazsa kart yalnız selamla çizilir", async () => {
    mocks.read_work_products.mockResolvedValue({ ok: false, error: "yok" });
    const card = await html(await WelcomeContent());
    expect(card).toContain("Merhaba Ayşe");
    expect(card).not.toContain("<a ");
  });
});
