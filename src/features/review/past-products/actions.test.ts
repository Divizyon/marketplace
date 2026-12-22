import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const requireProgramTeam = vi.fn();
const isProductMember = vi.fn();
const revalidatePath = vi.fn();
const revalidateTag = vi.fn();
const updateTag = vi.fn();
const createPastPeriodProductRpc = vi.fn();
const updatePastPeriodProductRpc = vi.fn();
const publishPastPeriodProductRpc = vi.fn();
const deletePastPeriodDraftRpc = vi.fn();
const findSimilarProductsRpc = vi.fn();
const archiveProgramManagedProductRpc = vi.fn();

const checkProductE6Scope = vi.fn();
const is_current_period = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
  updateTag: (...a: unknown[]) => updateTag(...a),
}));
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam: () => requireProgramTeam(),
  isProductMember: (...a: unknown[]) => isProductMember(...a),
  hasPermissionHint: (err: { code?: string; hint?: string | null } | null, hint: string) =>
    err?.code === "42501" && err?.hint === hint,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({})),
}));
vi.mock("./scope", () => ({
  E6_SCOPE_REQUIRED_ERROR:
    "Bu işlem yalnızca geçmiş dönem veya pasif ekipli ürünlerde yapılabilir.",
  PAST_PERIOD_SCOPE_REQUIRED_ERROR: "Bu işlem yalnızca geçmiş dönem ürünlerinde yapılabilir.",
  checkProductE6Scope: (...a: unknown[]) => checkProductE6Scope(...a),
}));
vi.mock("../product_period/current_period", () => ({
  is_current_period: (...a: unknown[]) => is_current_period(...a),
}));
vi.mock("./queries", () => ({
  loadCategoryUnits: async () =>
    new Map<string, string | null>([
      ["productivity", "yazilim"],
      ["short_film", "animasyon"],
    ]),
}));
vi.mock("./rpc", () => ({
  createPastPeriodProductRpc: (...a: unknown[]) => createPastPeriodProductRpc(...a),
  updatePastPeriodProductRpc: (...a: unknown[]) => updatePastPeriodProductRpc(...a),
  publishPastPeriodProductRpc: (...a: unknown[]) => publishPastPeriodProductRpc(...a),
  deletePastPeriodDraftRpc: (...a: unknown[]) => deletePastPeriodDraftRpc(...a),
  findSimilarProductsRpc: (...a: unknown[]) => findSimilarProductsRpc(...a),
  archiveProgramManagedProductRpc: (...a: unknown[]) => archiveProgramManagedProductRpc(...a),
}));

import { PERIOD_MESSAGES } from "../product_period/messages";
import {
  archiveManagedProductAction,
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
    is_current_period.mockResolvedValue({ ok: true, data: false });
    requireProgramTeam.mockResolvedValue(undefined);
    isProductMember.mockResolvedValue(false);
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "draft",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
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

  it("Animasyon kategorisinde platform olmadan yayımlanır; Yazılım'da platform zorunlu (T-157)", async () => {
    createPastPeriodProductRpc.mockResolvedValue({
      data: [{ id: "p-3", updated_at: "2026-12-13T10:00:00Z" }],
      error: null,
    });
    publishPastPeriodProductRpc.mockResolvedValue({ data: "2026-12-13T10:00:01Z", error: null });

    const animation = fullForm("publish");
    animation.set("category", "short_film");
    animation.delete("platform");
    expect(await createPastProductAction({}, animation)).toEqual({
      success: true,
      published: true,
      created_id: "p-3",
    });

    const software = fullForm("publish");
    software.delete("platform");
    const state = await createPastProductAction({}, software);
    expect(state.fieldErrors?.platform).toBeDefined();
  });

  it("taslak listesinden yayımlama ve silme aksiyonları çalışır", async () => {
    publishPastPeriodProductRpc.mockResolvedValue({ data: "2026-12-13T10:05:00Z", error: null });
    deletePastPeriodDraftRpc.mockResolvedValue({ data: "2026-12-13T10:06:00Z", error: null });

    expect(await publishPastDraftAction("p-1", "2026-12-13T10:00:00Z")).toEqual({ success: true });
    expect(await deletePastDraftAction("p-1", "2026-12-13T10:00:00Z")).toEqual({ success: true });
  });

  it("güncel dönemi her zaman reddeder: yeni geçmiş dönem ürünü RPC'siz hata döner (T-173)", async () => {
    is_current_period.mockResolvedValue({ ok: true, data: true });

    const state = await createPastProductAction({}, fullForm("draft"));
    expect(state.error).toBe(PERIOD_MESSAGES.current_period_past);
    expect(is_current_period).toHaveBeenCalledWith(expect.anything(), PERIOD_ID);
    expect(createPastPeriodProductRpc).not.toHaveBeenCalled();
  });

  it("dönem okunamazsa yeni ürün oluşturmaz (T-173)", async () => {
    is_current_period.mockResolvedValue({ ok: false, error: "Dönem listesi şu an okunamadı." });

    const state = await createPastProductAction({}, fullForm("draft"));
    expect(state.error).toBe("Dönem listesi şu an okunamadı.");
    expect(createPastPeriodProductRpc).not.toHaveBeenCalled();
  });

  it("geçmiş işaretli ürünü güncel döneme almayı reddeder; Pasif ekipli, işaretsiz ürün serbest (T-173)", async () => {
    is_current_period.mockResolvedValue({ ok: true, data: true });
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "draft",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
    const blocked = await updatePastProductAction(
      "p-1",
      "2026-12-13T10:00:00Z",
      {},
      fullForm("draft"),
    );
    expect(blocked.error).toBe(PERIOD_MESSAGES.current_period_past);
    expect(updatePastPeriodProductRpc).not.toHaveBeenCalled();

    is_current_period.mockClear();
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: false,
      is_passive_team: true,
      is_program_managed: true,
    });
    updatePastPeriodProductRpc.mockResolvedValue({ data: "2026-12-13T11:30:00Z", error: null });
    const allowed = await updatePastProductAction(
      "p-2",
      "2026-12-13T10:00:00Z",
      {},
      fullForm("draft"),
    );
    expect(allowed.success).toBe(true);
    expect(is_current_period).not.toHaveBeenCalled();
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

  it("yayındaki ürünü düzenlerken DB durumuna göre zorunlu alan eksikse RPC çağırmadan reddeder (T-087)", async () => {
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
    const fd = new FormData();
    fd.set("name", "Eksik Yayındaki Ürün");

    const state = await updatePastProductAction("p-1", "2026-12-13T10:00:00Z", {}, fd);
    expect(state.error).toContain("zorunlu alanlar");
    expect(updatePastPeriodProductRpc).not.toHaveBeenCalled();
  });

  it("arşivdeki üründe de zorunlu alanların boşaltılmasını engeller (T-087)", async () => {
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "archived",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
    const fd = new FormData();
    fd.set("name", "Eksik Arşivdeki Ürün");

    const state = await updatePastProductAction("p-1", "2026-12-13T10:00:00Z", {}, fd);
    expect(state.error).toContain("zorunlu alanlar");
    expect(updatePastPeriodProductRpc).not.toHaveBeenCalled();
  });

  it("kapsam dışı normal aktif ekip ürününde düzenleme, yayımlama ve silmeyi reddeder", async () => {
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "draft",
      is_past_period: false,
      is_passive_team: false,
      is_program_managed: false,
    });

    const upd = await updatePastProductAction(
      "p-norm",
      "2026-12-13T10:00:00Z",
      {},
      fullForm("draft"),
    );
    expect(upd.error).toContain("geçmiş dönem veya pasif ekipli");
    expect(updatePastPeriodProductRpc).not.toHaveBeenCalled();

    const pub = await publishPastDraftAction("p-norm", "2026-12-13T10:00:00Z");
    expect(pub.error).toContain("geçmiş dönem");
    expect(publishPastPeriodProductRpc).not.toHaveBeenCalled();

    const del = await deletePastDraftAction("p-norm", "2026-12-13T10:00:00Z");
    expect(del.error).toContain("geçmiş dönem");
    expect(deletePastPeriodDraftRpc).not.toHaveBeenCalled();
  });

  it("geçmiş dönem olmayan pasif ekipli ve dönemsiz ürün T-088 kapsamında düzenlenebilir", async () => {
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: false,
      is_passive_team: true,
      is_program_managed: true,
    });
    updatePastPeriodProductRpc.mockResolvedValue({ data: "2026-12-13T11:30:00Z", error: null });

    const fd = new FormData();
    fd.set("name", "Pasif Ekip Güncel Ürün");
    fd.set("team_id", TEAM_ID);

    const state = await updatePastProductAction("p-passive", "2026-12-13T10:00:00Z", {}, fd);
    expect(state.success).toBe(true);
    expect(updatePastPeriodProductRpc).toHaveBeenCalled();
  });

  it("geçerli düzenlemede update_past_period_product çağırıp ilgili yolları yeniler (T-087)", async () => {
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
    updatePastPeriodProductRpc.mockResolvedValue({ data: "2026-12-13T11:00:00Z", error: null });

    const state = await updatePastProductAction(
      "p-1",
      "2026-12-13T10:00:00Z",
      {},
      fullForm("draft"),
    );
    expect(state.success).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/review/past-products/p-1");
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/gecmis-urun");
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith("showcase:product-id:p-1");
    expect(updateTag).toHaveBeenCalledWith("showcase:product:gecmis-urun");
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
  });
});

describe("archiveManagedProductAction (T-087 · TS-F6.1-010)", () => {
  const PRODUCT_ID = "33333333-3333-4333-8333-333333333333";
  const UPDATED_AT = "2026-12-13T10:00:00.123456+00:00";
  const VALID_REASON = "  Yirmi karakterden uzun geçerli arşivleme gerekçesi  ";

  beforeEach(() => {
    vi.clearAllMocks();
    requireProgramTeam.mockResolvedValue(undefined);
    isProductMember.mockResolvedValue(false);
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
  });

  it("19 karakter gerekçeyi RPC çağırmadan gerekçe alan hatasıyla reddeder", async () => {
    const state = await archiveManagedProductAction(
      PRODUCT_ID,
      UPDATED_AT,
      {},
      " 1234567890123456789 ",
    );
    expect(state).toEqual({ fieldErrors: { reason: "Gerekçe en az 20 karakter olmalı." } });
    expect(archiveProgramManagedProductRpc).not.toHaveBeenCalled();
  });

  it("kendi ekibinin ürününde RPC çağırmadan reddeder", async () => {
    isProductMember.mockResolvedValue(true);
    const state = await archiveManagedProductAction(PRODUCT_ID, UPDATED_AT, {}, VALID_REASON);
    expect(state.error).toContain("Kendi ekibinizin ürünü");
    expect(archiveProgramManagedProductRpc).not.toHaveBeenCalled();
  });

  it("E6 kapsamı dışındaki normal üründe RPC çağırmadan reddeder", async () => {
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: false,
      is_passive_team: false,
      is_program_managed: false,
    });
    const state = await archiveManagedProductAction(PRODUCT_ID, UPDATED_AT, {}, VALID_REASON);
    expect(state.error).toContain("geçmiş dönem veya pasif ekipli");
    expect(archiveProgramManagedProductRpc).not.toHaveBeenCalled();
  });

  it("RPC 22023 hatasını gerekçe alanında, 42501 hatasını hint'e göre gösterir", async () => {
    archiveProgramManagedProductRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "22023", hint: "archive_reason_too_short" },
    });
    expect(await archiveManagedProductAction(PRODUCT_ID, UPDATED_AT, {}, VALID_REASON)).toEqual({
      fieldErrors: { reason: "Gerekçe en az 20 karakter olmalı." },
    });

    archiveProgramManagedProductRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", hint: "program_managed_product_required" },
    });
    expect(
      (await archiveManagedProductAction(PRODUCT_ID, UPDATED_AT, {}, VALID_REASON)).error,
    ).toContain("geçmiş dönem veya pasif ekipli");

    archiveProgramManagedProductRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", hint: "past_product_permission_required" },
    });
    expect(
      (await archiveManagedProductAction(PRODUCT_ID, UPDATED_AT, {}, VALID_REASON)).error,
    ).toContain("yetkisi gerekli");

    archiveProgramManagedProductRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", hint: "own_team_product" },
    });
    expect(
      (await archiveManagedProductAction(PRODUCT_ID, UPDATED_AT, {}, VALID_REASON)).error,
    ).toContain("Kendi ekibinizin ürünü");
  });

  it("RPC null dönerse kayıt değişmiş mesajı verir", async () => {
    archiveProgramManagedProductRpc.mockResolvedValue({ data: null, error: null });
    const state = await archiveManagedProductAction(PRODUCT_ID, UPDATED_AT, {}, VALID_REASON);
    expect(state.error).toContain("değişmiş");
  });

  it("geçerli çağrıda kırpılmış gerekçeyle RPC çağırır ve yolları yeniler", async () => {
    archiveProgramManagedProductRpc.mockResolvedValue({
      data: "2026-12-13T11:00:00Z",
      error: null,
    });
    const state = await archiveManagedProductAction(PRODUCT_ID, UPDATED_AT, {}, VALID_REASON);
    expect(state).toEqual({ success: true });
    expect(archiveProgramManagedProductRpc).toHaveBeenCalledWith(expect.anything(), {
      p_product_id: PRODUCT_ID,
      p_updated_at: UPDATED_AT,
      p_reason: VALID_REASON.trim(),
    });
    expect(revalidatePath).toHaveBeenCalledWith("/review/published");
    expect(revalidatePath).toHaveBeenCalledWith(`/review/past-products/${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
  });
});
