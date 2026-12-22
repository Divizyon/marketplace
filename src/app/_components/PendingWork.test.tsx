import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PendingWorkDot, WorkTag } from "./PendingWork";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  read_work_products: vi.fn(),
  read_waiting_queue: vi.fn(),
}));

vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel: vi.fn() }));
vi.mock("@/features/product-submission/queries", () => ({
  read_work_products: mocks.read_work_products,
}));
vi.mock("@/features/review/queue-queries", () => ({
  read_waiting_queue: mocks.read_waiting_queue,
}));

const product = (status: string, rejection_reason: string | null = null) => ({
  id: status,
  name: "Harita",
  slug: null,
  status,
  rejection_reason,
  updated_at: "2026-12-10T10:00:00Z",
  has_pending_revision: false,
});
const waiting = { productId: "a", name: "A", submittedAt: "2026-12-01T10:00:00Z" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSessionUser.mockResolvedValue({ id: "u1" });
  mocks.read_waiting_queue.mockResolvedValue(null);
});

describe("Hesap sekmesinin iş göstergeleri (T-198)", () => {
  it("ziyaretçide nokta ve etiket yok, iş sorgusu yapılmaz", async () => {
    mocks.getSessionUser.mockResolvedValue(null);
    expect(await PendingWorkDot()).toBeNull();
    expect(await WorkTag({ kind: "team" })).toBeNull();
    expect(mocks.read_waiting_queue).not.toHaveBeenCalled();
    expect(mocks.read_work_products).not.toHaveBeenCalled();
  });

  it("düzeltme bekleyen üründe nokta ve ekran okuyucu metni", async () => {
    mocks.read_work_products.mockResolvedValue({ ok: true, data: [product("draft", "Eksik")] });
    const { container } = render(await PendingWorkDot());
    expect(container).toHaveTextContent("Bekleyen işin var");
    expect(await WorkTag({ kind: "team" })).toBe("1 düzeltme");
    expect(await WorkTag({ kind: "program" })).toBeNull();
  });

  it("yapılacak iş yoksa nokta yok, etiket durumu yazar", async () => {
    mocks.read_work_products.mockResolvedValue({ ok: true, data: [product("pending_review")] });
    expect(await PendingWorkDot()).toBeNull();
    expect(await WorkTag({ kind: "team" })).toBe("1 incelemede");
  });

  it("Program Ekibi: kuyruk doluysa nokta ve sayı, boşsa ikisi de yok", async () => {
    mocks.read_waiting_queue.mockResolvedValue({ ok: true, data: [waiting] });
    expect(await PendingWorkDot()).not.toBeNull();
    expect(await WorkTag({ kind: "program" })).toBe("1");
    expect(await WorkTag({ kind: "team" })).toBeNull();

    mocks.read_waiting_queue.mockResolvedValue({ ok: true, data: [] });
    expect(await PendingWorkDot()).toBeNull();
    expect(await WorkTag({ kind: "program" })).toBeNull();
  });

  it("veri okunamazsa hiçbiri çizilmez", async () => {
    mocks.read_work_products.mockResolvedValue({ ok: false, error: "yok" });
    expect(await PendingWorkDot()).toBeNull();
    expect(await WorkTag({ kind: "team" })).toBeNull();
  });
});
