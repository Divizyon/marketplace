import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireProgramTeam, callReviewProductComment } = vi.hoisted(() => ({
  requireProgramTeam: vi.fn(),
  callReviewProductComment: vi.fn(),
}));

vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("./rpc", () => ({ callReviewProductComment }));

const { reviewProductComment } = await import("./actions");

// Sentetik kimlik (repo public).
const COMMENT_ID = "00000000-0000-4000-8000-0000000000c1";

beforeEach(() => {
  vi.clearAllMocks();
  requireProgramTeam.mockResolvedValue(undefined);
  callReviewProductComment.mockResolvedValue({ ok: true });
});

describe("reviewProductComment (T-154)", () => {
  it("onaylar: önce Program Ekibi yetkisi, sonra gerekçesiz RPC", async () => {
    await expect(reviewProductComment(COMMENT_ID, "approved")).resolves.toEqual({ ok: true });
    expect(requireProgramTeam).toHaveBeenCalledTimes(1);
    expect(callReviewProductComment).toHaveBeenCalledWith(COMMENT_ID, "approved", null);
  });

  it("reddeder: gerekçe kırpılır; boş gerekçe null gider", async () => {
    await reviewProductComment(COMMENT_ID, "rejected", "  Konu dışı  ");
    expect(callReviewProductComment).toHaveBeenLastCalledWith(COMMENT_ID, "rejected", "Konu dışı");

    await reviewProductComment(COMMENT_ID, "rejected", "   ");
    expect(callReviewProductComment).toHaveBeenLastCalledWith(COMMENT_ID, "rejected", null);
  });

  it.each([
    ["geçersiz kimlik", "x", "approved", undefined],
    ["geçersiz karar", COMMENT_ID, "deleted", undefined],
    ["onayla birlikte gerekçe", COMMENT_ID, "approved", "olmaz"],
    ["metin olmayan gerekçe", COMMENT_ID, "rejected", 5],
  ])("geçersiz istek RPC'ye gitmez: %s", async (_, id, decision, reason) => {
    await expect(reviewProductComment(id, decision, reason)).resolves.toEqual({
      ok: false,
      error: "Karar isteği geçersiz.",
    });
    expect(callReviewProductComment).not.toHaveBeenCalled();
  });

  it("500 karakteri aşan gerekçe reddedilir", async () => {
    await expect(reviewProductComment(COMMENT_ID, "rejected", "a".repeat(501))).resolves.toEqual({
      ok: false,
      error: "Gerekçe en fazla 500 karakter olabilir.",
    });
    expect(callReviewProductComment).not.toHaveBeenCalled();
  });

  it("Program Ekibi değilse RPC'ye gitmeden durur", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Bu sayfa yalnızca Program Ekibine açıktır."));
    await expect(reviewProductComment(COMMENT_ID, "approved")).rejects.toThrow();
    expect(callReviewProductComment).not.toHaveBeenCalled();
  });

  it.each([
    ["forbidden", "Yorum onaylama yetkin yok."],
    ["conflict", "Bu yorum artık onay beklemiyor; liste yenilendi."],
    ["rpc", "Karar kaydedilemedi. Tekrar dene."],
  ])("RPC sonucu %s anlaşılır mesaja çevrilir", async (kind, error) => {
    callReviewProductComment.mockResolvedValue({ ok: false, kind });
    await expect(reviewProductComment(COMMENT_ID, "approved")).resolves.toEqual({
      ok: false,
      error,
    });
  });
});
