import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const requireProgramTeam = vi.fn();
const revalidatePath = vi.fn();
const createPastPeriodProductRpc = vi.fn();
const updatePastPeriodProductRpc = vi.fn();
const publishPastPeriodProductRpc = vi.fn();
const deletePastPeriodDraftRpc = vi.fn();
const findSimilarProductsRpc = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam: () => requireProgramTeam(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({})),
}));
vi.mock("./rpc", () => ({
  createPastPeriodProductRpc: (...a: unknown[]) => createPastPeriodProductRpc(...a),
  updatePastPeriodProductRpc: (...a: unknown[]) => updatePastPeriodProductRpc(...a),
  publishPastPeriodProductRpc: (...a: unknown[]) => publishPastPeriodProductRpc(...a),
  deletePastPeriodDraftRpc: (...a: unknown[]) => deletePastPeriodDraftRpc(...a),
  findSimilarProductsRpc: (...a: unknown[]) => findSimilarProductsRpc(...a),
}));

import {
  checkSimilarProductsAction,
  createPastProductAction,
  deletePastDraftAction,
  publishPastDraftAction,
  updatePastProductAction,
} from "./actions";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const TEAM_ID = "22222222-2222-4222-8222-222222222222";

function fullForm(intent: "draft" | "publish"): FormData {
  const fd = new FormData();
  fd.set("intent", intent);
  fd.set("name", "Geçmiş Ürün");
  fd.set("summary", "Bu geçmiş dönem ürünü için yeterince uzun bir özet.");
  fd.set("description", "Kısa açıklama.");
  fd.set("category", "productivity");
  fd.set("platform", "web");
  fd.set("source", "independent");
  fd.set("slug", "gecmis-urun");
  fd.set("period_id", PERIOD_ID);
  fd.set("team_id", TEAM_ID);
  return fd;
}

describe("past-products actions (T-086)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireProgramTeam.mockResolvedValue(undefined);
  });

  it("taslak kaydında yalnızca adla create_past_period_product çağırır, yayımlamaz", async () => {
    createPastPeriodProductRpc.mockResolvedValue({
      data: [{ id: "p-1", updated_at: "2026-12-13T10:00:00Z" }],
      error: null,
    });

    const fd = new FormData();
    fd.set("intent", "draft");
    fd.set("name", "Yalnız Adlı Taslak");

    const state = await createPastProductAction({}, fd);
    expect(state).toEqual({ success: true, published: false, created_id: "p-1" });
    expect(publishPastPeriodProductRpc).not.toHaveBeenCalled();
  });

  it("yayımlama niyetinde eksik alan varsa RPC çağırmadan alan hataları döner", async () => {
    const fd = new FormData();
    fd.set("intent", "publish");
    fd.set("name", "Eksik Ürün");

    const state = await createPastProductAction({}, fd);
    expect(state.error).toContain("eksik");
    expect(state.fieldErrors?.period_id).toBeTruthy();
    expect(state.fieldErrors?.team_id).toBeTruthy();
    expect(createPastPeriodProductRpc).not.toHaveBeenCalled();
  });

  it("yayımlama niyetinde tüm alanlar tamamsa oluşturup incelemesiz yayımlar", async () => {
    createPastPeriodProductRpc.mockResolvedValue({
      data: [{ id: "p-2", updated_at: "2026-12-13T10:00:00Z" }],
      error: null,
    });
    publishPastPeriodProductRpc.mockResolvedValue({
      data: "2026-12-13T10:00:01Z",
      error: null,
    });

    const state = await createPastProductAction({}, fullForm("publish"));
    expect(state).toEqual({ success: true, published: true, created_id: "p-2" });
    expect(publishPastPeriodProductRpc).toHaveBeenCalledWith(expect.anything(), {
      p_product_id: "p-2",
      p_expected_updated_at: "2026-12-13T10:00:00Z",
    });
  });

  it("taslak listesinden yayımlama ve silme aksiyonları çalışır", async () => {
    publishPastPeriodProductRpc.mockResolvedValue({ data: "2026-12-13T10:05:00Z", error: null });
    deletePastPeriodDraftRpc.mockResolvedValue({ data: "2026-12-13T10:06:00Z", error: null });

    expect(await publishPastDraftAction("p-1", "2026-12-13T10:00:00Z")).toEqual({ success: true });
    expect(await deletePastDraftAction("p-1", "2026-12-13T10:00:00Z")).toEqual({ success: true });
  });

  it("benzer ad araması sonuçları döndürür", async () => {
    findSimilarProductsRpc.mockResolvedValue({
      data: [{ id: "p-9", name: "Geçmiş Uygulama", slug: "gecmis-uygulama", status: "published" }],
      error: null,
    });

    const matches = await checkSimilarProductsAction("Geçmiş");
    expect(matches).toHaveLength(1);
    expect(matches[0]?.name).toBe("Geçmiş Uygulama");
  });

  it("yayındaki ürünü düzenlerken zorunlu alan eksikse RPC çağırmadan reddeder (T-087)", async () => {
    const fd = new FormData();
    fd.set("name", "Eksik Yayındaki Ürün");

    const state = await updatePastProductAction(
      "p-1",
      "2026-12-13T10:00:00Z",
      "published",
      {},
      fd,
    );
    expect(state.error).toContain("zorunlu alanlar");
    expect(updatePastPeriodProductRpc).not.toHaveBeenCalled();
  });

  it("geçerli düzenlemede update_past_period_product çağırıp ilgili yolları yeniler (T-087)", async () => {
    updatePastPeriodProductRpc.mockResolvedValue({ data: "2026-12-13T11:00:00Z", error: null });

    const state = await updatePastProductAction(
      "p-1",
      "2026-12-13T10:00:00Z",
      "published",
      {},
      fullForm("draft"),
    );
    expect(state.success).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/review/past-products/p-1");
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/gecmis-urun");
  });
});
