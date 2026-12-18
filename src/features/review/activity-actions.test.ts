import { beforeEach, describe, expect, it, vi } from "vitest";
import { ok } from "@/shared/result";

vi.mock("server-only", () => ({}));

const requireProgramTeam = vi.fn();
const loadProductActivityLogPage = vi.fn();

vi.mock("@/lib/auth/permissions", () => ({
  PROGRAM_TEAM_REQUIRED: "Bu sayfa yalnızca program ekibine açıktır.",
  requireProgramTeam: () => requireProgramTeam(),
}));

vi.mock("@/shared/activity-log/queries", () => ({
  loadProductActivityLogPage: (...args: unknown[]) => loadProductActivityLogPage(...args),
}));

import { loadMoreReviewProductActivity } from "./activity-actions";

const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";

describe("loadMoreReviewProductActivity", () => {
  beforeEach(() => {
    requireProgramTeam.mockReset();
    loadProductActivityLogPage.mockReset();
  });

  it("Program Ekibi olmayan kullanıcıyı reddeder ve sorguyu çağırmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("forbidden"));

    const result = await loadMoreReviewProductActivity(PRODUCT_ID, 50);

    expect(result).toEqual({
      ok: false,
      error: "Bu sayfa yalnızca program ekibine açıktır.",
    });
    expect(loadProductActivityLogPage).not.toHaveBeenCalled();
  });

  it("geçersiz ürün kimliği ya da before_id için sorgu atmaz", async () => {
    requireProgramTeam.mockResolvedValue({ id: "u-program" });

    expect((await loadMoreReviewProductActivity("not-a-uuid", 10)).ok).toBe(false);
    expect((await loadMoreReviewProductActivity(PRODUCT_ID, 0)).ok).toBe(false);
    expect((await loadMoreReviewProductActivity(PRODUCT_ID, -5)).ok).toBe(false);
    expect(loadProductActivityLogPage).not.toHaveBeenCalled();
  });

  it("geçerli istekte before_id ile sonraki sayfayı okur", async () => {
    requireProgramTeam.mockResolvedValue({ id: "u-program" });
    const page = { entries: [], has_more: false, next_before_id: null };
    loadProductActivityLogPage.mockResolvedValue(ok(page));

    const result = await loadMoreReviewProductActivity(PRODUCT_ID, 42);

    expect(loadProductActivityLogPage).toHaveBeenCalledWith(PRODUCT_ID, { before_id: 42 });
    expect(result).toEqual(ok(page));
  });
});
