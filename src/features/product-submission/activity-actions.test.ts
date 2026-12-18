import { beforeEach, describe, expect, it, vi } from "vitest";
import { ok } from "@/shared/result";

vi.mock("server-only", () => ({}));

const requireProductMember = vi.fn();
const loadProductActivityLogPage = vi.fn();

vi.mock("@/lib/auth/permissions", () => ({
  PRODUCT_MEMBERSHIP_REQUIRED: "Bu ürünün ekibinde değilsiniz.",
  requireProductMember: (id: string) => requireProductMember(id),
}));

vi.mock("@/shared/activity-log/queries", () => ({
  loadProductActivityLogPage: (...args: unknown[]) => loadProductActivityLogPage(...args),
}));

import { loadMoreProductActivity } from "./activity-actions";

const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";

describe("loadMoreProductActivity", () => {
  beforeEach(() => {
    requireProductMember.mockReset();
    loadProductActivityLogPage.mockReset();
  });

  it("ürün ekibinde olmayan kullanıcıyı reddeder ve sorguyu çağırmaz", async () => {
    requireProductMember.mockRejectedValue(new Error("forbidden"));

    const result = await loadMoreProductActivity(PRODUCT_ID, 25);

    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(result).toEqual({ ok: false, error: "Bu ürünün ekibinde değilsiniz." });
    expect(loadProductActivityLogPage).not.toHaveBeenCalled();
  });

  it("geçersiz ürün kimliği ya da before_id için yetki/sorgu çağırmaz", async () => {
    expect((await loadMoreProductActivity("bad-id", 10)).ok).toBe(false);
    expect((await loadMoreProductActivity(PRODUCT_ID, 0)).ok).toBe(false);
    expect((await loadMoreProductActivity(PRODUCT_ID, -1)).ok).toBe(false);
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(loadProductActivityLogPage).not.toHaveBeenCalled();
  });

  it("geçerli ekip üyesi isteğinde before_id ile sonraki sayfayı okur", async () => {
    requireProductMember.mockResolvedValue({ id: "u-team" });
    const page = { entries: [], has_more: false, next_before_id: null };
    loadProductActivityLogPage.mockResolvedValue(ok(page));

    const result = await loadMoreProductActivity(PRODUCT_ID, 15);

    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(loadProductActivityLogPage).toHaveBeenCalledWith(PRODUCT_ID, { before_id: 15 });
    expect(result).toEqual(ok(page));
  });
});
