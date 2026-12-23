import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ schema: () => ({ rpc }) }),
}));

const { callReviewProductComment, countPendingComments, listPendingComments } =
  await import("./rpc");

const COMMENT_ID = "00000000-0000-4000-8000-0000000000c1";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("listPendingComments (T-154)", () => {
  it("satırları eşler; yazar adı yoksa 'Divizyon katılımcısı', yazar kimliği dönmez", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          id: COMMENT_ID,
          product_id: "p1",
          product_name: "Örnek Ürün",
          product_slug: "ornek-urun",
          author_id: "u1",
          author_name: null,
          author_surname: null,
          body: "Yorum",
          created_at: "2026-12-18T10:00:00Z",
        },
      ],
      error: null,
    });

    const result = await listPendingComments();

    expect(rpc).toHaveBeenCalledWith("list_pending_product_comments");
    expect(result).toEqual({
      ok: true,
      data: [
        {
          id: COMMENT_ID,
          productName: "Örnek Ürün",
          productSlug: "ornek-urun",
          authorName: "Divizyon katılımcısı",
          body: "Yorum",
          createdAt: "2026-12-18T10:00:00Z",
        },
      ],
    });
  });

  it("izin yoksa (42501) forbidden; sayı null", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "yetki" } });
    await expect(listPendingComments()).resolves.toEqual({ ok: false, kind: "forbidden" });
    await expect(countPendingComments()).resolves.toBeNull();
  });

  it("sayı bekleyen yorum sayısıdır; hata fırlasa da panel düşmez", async () => {
    rpc.mockResolvedValue({ data: [{}, {}], error: null });
    await expect(countPendingComments()).resolves.toBe(2);
    rpc.mockRejectedValue(new Error("ağ"));
    await expect(countPendingComments()).resolves.toBeNull();
  });
});

describe("callReviewProductComment (T-154)", () => {
  it("karar ve gerekçeyi RPC'ye verir", async () => {
    rpc.mockResolvedValue({ data: "2026-12-18T10:00:00Z", error: null });
    await expect(callReviewProductComment(COMMENT_ID, "rejected", "Konu dışı")).resolves.toEqual({
      ok: true,
    });
    expect(rpc).toHaveBeenCalledWith("review_product_comment", {
      p_comment_id: COMMENT_ID,
      p_decision: "rejected",
      p_reason: "Konu dışı",
    });
  });

  it.each([
    [{ data: null, error: null }, "conflict"],
    [{ data: null, error: { code: "42501", message: "" } }, "forbidden"],
    [{ data: null, error: { code: "22023", message: "" } }, "invalid"],
    [{ data: null, error: { code: "XX000", message: "" } }, "rpc"],
  ])("%j → %s", async (response, kind) => {
    rpc.mockResolvedValue(response);
    await expect(callReviewProductComment(COMMENT_ID, "approved", null)).resolves.toEqual({
      ok: false,
      kind,
    });
  });
});
