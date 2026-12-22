import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  archive_product,
  set_product_past_period,
  set_product_period,
  unarchive_product,
  unpublish_product,
} from "./actions";
import { OWN_TEAM_PRODUCT } from "./own_team";
import { PERIOD_MESSAGES } from "./product_period/messages";

const { createClient, requireProgramTeam, isProductMember, revalidatePath, revalidateTag, updateTag } =
  vi.hoisted(() => ({
    createClient: vi.fn(),
    requireProgramTeam: vi.fn(),
    isProductMember: vi.fn(),
    revalidatePath: vi.fn(),
    revalidateTag: vi.fn(),
    updateTag: vi.fn(),
  }));
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam,
  isProductMember,
  hasPermissionHint: (e: { code?: string; hint?: string } | null, hint: string) =>
    e?.code === "42501" && e.hint === hint,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("next/cache", () => ({ revalidatePath, revalidateTag, updateTag }));
vi.mock("server-only", () => ({}));
const { is_current_period, isPastPeriodProductRpc } = vi.hoisted(() => ({
  is_current_period: vi.fn(),
  isPastPeriodProductRpc: vi.fn(),
}));
vi.mock("./product_period/current_period", () => ({ is_current_period }));
vi.mock("./past-products/rpc", () => ({ isPastPeriodProductRpc }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000024";
const UPDATED_AT = "2026-12-05T10:00:00.123456+00:00";
const NEW_UPDATED_AT = "2026-12-05T10:00:00.654321+00:00";
const REASON = "12345678901234567890";
const NO_ACCESS = "Ürün okunamadı ya da yayından kaldırma yetkiniz yok.";

const rpc = vi.fn();
const query = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
};
const from = vi.fn(() => query);
const schema = vi.fn(() => ({ from, rpc }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  isProductMember.mockResolvedValue(false);
  createClient.mockResolvedValue({ schema });
  rpc.mockResolvedValue({ data: NEW_UPDATED_AT, error: null });
  query.maybeSingle.mockResolvedValue({ data: null, error: null });
  is_current_period.mockResolvedValue({ ok: true, data: false });
  isPastPeriodProductRpc.mockResolvedValue({ data: false, error: null });
});

describe("unpublish_product action", () => {
  it("RPC'ye kırpılmış gerekçeyi ve özgün sürümü iletir, dört rotayı doğru imzayla yeniler", async () => {
    await expect(
      unpublish_product(PRODUCT_ID, UPDATED_AT, {}, "  " + REASON + "  "),
    ).resolves.toEqual({ success: true });

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(schema).toHaveBeenCalledExactlyOnceWith("marketplace");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("unpublish_product", {
      p_product_id: PRODUCT_ID,
      p_updated_at: UPDATED_AT,
      p_reason: REASON,
    });
    expect(from).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledTimes(4);
    expect(revalidatePath).toHaveBeenCalledWith("/review/published");
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/[slug]", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/products/" + PRODUCT_ID);
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
  });

  it("geçersiz girdide de önce yetkiyi denetler, yetki kontrolü düşerse DB'ye gitmez", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi yetkisi gerekiyor."));

    await expect(unpublish_product("geçersiz", UPDATED_AT, {}, "")).rejects.toThrow(
      "Program Ekibi yetkisi gerekiyor.",
    );
    expect(createClient).not.toHaveBeenCalled();
  });

  it("kısa gerekçeyi sunucuda reddeder ve RPC çağırmaz", async () => {
    expect(await unpublish_product(PRODUCT_ID, UPDATED_AT, {}, " kısa ")).toEqual({
      fieldErrors: { reason: "Gerekçe en az 20 karakter olmalı." },
    });
    expect(requireProgramTeam).toHaveBeenCalledOnce();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("RPC 22023 dönerse gerekçe alanında hata gösterir", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "invalid reason" } });

    expect(await unpublish_product(PRODUCT_ID, UPDATED_AT, {}, REASON)).toEqual({
      fieldErrors: { reason: "Gerekçe en az 20 karakter olmalı." },
    });
    expect(from).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("RPC 42501 dönerse erişim hatası gösterir", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "not authenticated" } });

    expect(await unpublish_product(PRODUCT_ID, UPDATED_AT, {}, REASON)).toEqual({
      error: NO_ACCESS,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("kendi ekibinin ürünü: RPC çağrılmaz, PO metni döner ve liste yenilenir", async () => {
    isProductMember.mockResolvedValue(true);
    expect(await unpublish_product(PRODUCT_ID, UPDATED_AT, {}, REASON)).toEqual({
      error: OWN_TEAM_PRODUCT,
    });
    expect(isProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/review/published");
  });

  it('RPC 42501 + own_team_product → PO metni ("yetkiniz yok" değil)', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", hint: "own_team_product", message: "x" },
    });
    expect(await unpublish_product(PRODUCT_ID, UPDATED_AT, {}, REASON)).toEqual({
      error: OWN_TEAM_PRODUCT,
    });
  });

  describe("RPC NULL dönerse", () => {
    beforeEach(() => {
      rpc.mockResolvedValue({ data: null, error: null });
    });

    it.each([
      [{ status: "unpublished", updated_at: NEW_UPDATED_AT }, null, "Ürün artık yayında değil."],
      [
        { status: "published", updated_at: NEW_UPDATED_AT },
        null,
        "Ürün başka bir oturumda değişti. Sayfayı yenileyip tekrar deneyin.",
      ],
      [null, null, NO_ACCESS],
      [null, { message: "read error" }, NO_ACCESS],
      [{ status: "published", updated_at: UPDATED_AT }, null, NO_ACCESS],
    ])("yeniden okunan duruma göre ayrı bir mesaj döner (%j, %j)", async (data, error, message) => {
      query.maybeSingle.mockResolvedValue({ data, error });

      expect(await unpublish_product(PRODUCT_ID, UPDATED_AT, {}, REASON)).toEqual({
        error: message,
      });
      expect(from).toHaveBeenCalledExactlyOnceWith("products");
      expect(query.select).toHaveBeenCalledExactlyOnceWith("status, updated_at");
      expect(query.eq).toHaveBeenCalledWith("id", PRODUCT_ID);
      expect(query.eq).toHaveBeenCalledWith("is_deleted", false);
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });
});

describe.each([
  {
    name: "archive_product",
    action: archive_product,
    from_status: "published",
    other_status: "unpublished",
    wrong_status: "Ürün artık yayında değil.",
    no_access: "Ürün okunamadı ya da arşivleme yetkiniz yok.",
  },
  {
    name: "unarchive_product",
    action: unarchive_product,
    from_status: "archived",
    other_status: "published",
    wrong_status: "Ürün artık arşivde değil.",
    no_access: "Ürün okunamadı ya da yayına alma yetkiniz yok.",
  },
])("$name action", ({ name, action, from_status, other_status, wrong_status, no_access }) => {
  it("RPC'ye id ve özgün sürümü iletir, dört rotayı yeniler", async () => {
    await expect(action(PRODUCT_ID, UPDATED_AT)).resolves.toEqual({ success: true });

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(rpc).toHaveBeenCalledExactlyOnceWith(name, {
      p_product_id: PRODUCT_ID,
      p_updated_at: UPDATED_AT,
    });
    expect(revalidatePath.mock.calls).toEqual([
      ["/review/published"],
      ["/"],
      ["/showcase/[slug]", "page"],
      ["/products/" + PRODUCT_ID],
    ]);
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
  });

  it("yetki kontrolü düşerse ya da girdi geçersizse RPC çağırmaz", async () => {
    expect(await action("geçersiz", UPDATED_AT)).toEqual({
      error: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin.",
    });
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi yetkisi gerekiyor."));
    await expect(action(PRODUCT_ID, UPDATED_AT)).rejects.toThrow("Program Ekibi yetkisi");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("kendi ekibinin ürünü: RPC çağrılmaz, PO metni döner", async () => {
    isProductMember.mockResolvedValue(true);
    expect(await action(PRODUCT_ID, UPDATED_AT)).toEqual({ error: OWN_TEAM_PRODUCT });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("RPC 42501 + own_team_product → PO metni; hint'siz 42501 yetki mesajı kalır", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", hint: "own_team_product", message: "x" },
    });
    expect(await action(PRODUCT_ID, UPDATED_AT)).toEqual({ error: OWN_TEAM_PRODUCT });
  });

  it("42501 yetki hatasına, diğer RPC hatası genel mesaja çevrilir; yenileme yoktur", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "x" } });
    expect(await action(PRODUCT_ID, UPDATED_AT)).toEqual({ error: no_access });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST202", message: "x" } });
    expect((await action(PRODUCT_ID, UPDATED_AT)).error).toMatch(/Lütfen tekrar deneyin/);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["durum değişmiş", { status: other_status, updated_at: NEW_UPDATED_AT }, null, wrong_status],
    [
      "sürüm değişmiş",
      { status: from_status, updated_at: NEW_UPDATED_AT },
      null,
      "Ürün başka bir oturumda değişti. Sayfayı yenileyip tekrar deneyin.",
    ],
    ["ürün okunamıyor", null, null, no_access],
    ["okuma hatası", null, { message: "read error" }, no_access],
    ["durum ve sürüm aynı", { status: from_status, updated_at: UPDATED_AT }, null, no_access],
  ])("RPC null döndü, %s", async (_case, data, error, message) => {
    rpc.mockResolvedValue({ data: null, error: null });
    query.maybeSingle.mockResolvedValue({ data, error });

    expect(await action(PRODUCT_ID, UPDATED_AT)).toEqual({ error: message });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("set_product_past_period action", () => {
  it("Program Ekibi yetkisini doğrular, iki değeri iletir ve ürün kaydını yeniler", async () => {
    const form = new FormData();
    form.set("is_past_period", "true");
    rpc.mockResolvedValue({ data: true, error: null });

    await expect(set_product_past_period(PRODUCT_ID, false, {}, form)).resolves.toEqual({
      success: true,
    });
    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_product_past_period", {
      p_product_id: PRODUCT_ID,
      p_is_past_period: true,
      p_expected_mark: false,
    });
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/review/${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:dictionaries");
  });

  it("yetki hatasında ürün kaydına yazmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi"));
    const form = new FormData();
    form.set("is_past_period", "true");

    await expect(set_product_past_period(PRODUCT_ID, false, {}, form)).rejects.toThrow(
      "Program Ekibi",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("boş değeri reddeder, eski formun RPC sonucunda sayfayı yenilemez", async () => {
    const form = new FormData();
    await expect(set_product_past_period(PRODUCT_ID, false, {}, form)).resolves.toEqual({
      error: "Evet ya da Hayır seçin.",
    });
    expect(rpc).not.toHaveBeenCalled();

    form.set("is_past_period", "false");
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(set_product_past_period(PRODUCT_ID, false, {}, form)).resolves.toEqual({
      error: "Ürün veya işaret değişti. Sayfayı yenileyip tekrar deneyin.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("güncel dönem kuralı (T-173)", () => {
  const PERIOD_ID = "00000000-0000-4000-8000-0000000000aa";
  const mark = (value: "true" | "false") => {
    const data = new FormData();
    data.set("is_past_period", value);
    return data;
  };
  const period_form = (value: string) => {
    const data = new FormData();
    data.set("period_id", value);
    return data;
  };

  it("güncel dönemdeki ürünü geçmiş dönem olarak işaretlemeyi RPC'siz reddeder", async () => {
    query.maybeSingle.mockResolvedValue({ data: { period_id: PERIOD_ID }, error: null });
    is_current_period.mockResolvedValue({ ok: true, data: true });

    await expect(set_product_past_period(PRODUCT_ID, false, {}, mark("true"))).resolves.toEqual({
      error: PERIOD_MESSAGES.current_period_past,
    });
    expect(is_current_period).toHaveBeenCalledWith(expect.anything(), PERIOD_ID);
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("güncel dönemdeki ürünün geçmiş dönem işaretini kaldırmaya (Hayır) izin verir", async () => {
    is_current_period.mockResolvedValue({ ok: true, data: true });
    rpc.mockResolvedValue({ data: true, error: null });

    await expect(set_product_past_period(PRODUCT_ID, true, {}, mark("false"))).resolves.toEqual({
      success: true,
    });
    expect(is_current_period).not.toHaveBeenCalled();
  });

  it("dönem okunamazsa işaretlemez", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: { message: "x" } });
    await expect(set_product_past_period(PRODUCT_ID, false, {}, mark("true"))).resolves.toEqual({
      error: PERIOD_MESSAGES.read_failed,
    });

    query.maybeSingle.mockResolvedValue({ data: { period_id: PERIOD_ID }, error: null });
    is_current_period.mockResolvedValue({ ok: false, error: "Dönem listesi şu an okunamadı." });
    await expect(set_product_past_period(PRODUCT_ID, false, {}, mark("true"))).resolves.toEqual({
      error: "Dönem listesi şu an okunamadı.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("geçmiş işaretli ürünü güncel döneme geçirmeyi reddeder", async () => {
    is_current_period.mockResolvedValue({ ok: true, data: true });
    isPastPeriodProductRpc.mockResolvedValue({ data: true, error: null });

    await expect(
      set_product_period(PRODUCT_ID, UPDATED_AT, {}, period_form(PERIOD_ID)),
    ).resolves.toEqual({ error: PERIOD_MESSAGES.current_period_past });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("geçmiş işareti olmayan ürünü güncel döneme geçirebilir; dönemi boşaltmak serbesttir", async () => {
    is_current_period.mockResolvedValue({ ok: true, data: true });
    await expect(
      set_product_period(PRODUCT_ID, UPDATED_AT, {}, period_form(PERIOD_ID)),
    ).resolves.toEqual({ success: true });

    isPastPeriodProductRpc.mockResolvedValue({ data: true, error: null });
    is_current_period.mockResolvedValue({ ok: true, data: false });
    await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, period_form(""))).resolves.toEqual({
      success: true,
    });
    expect(isPastPeriodProductRpc).toHaveBeenCalledTimes(1);
  });

  it("işaret okunamazsa dönemi değiştirmez", async () => {
    is_current_period.mockResolvedValue({ ok: true, data: true });
    isPastPeriodProductRpc.mockResolvedValue({ data: null, error: { message: "x" } });
    await expect(
      set_product_period(PRODUCT_ID, UPDATED_AT, {}, period_form(PERIOD_ID)),
    ).resolves.toEqual({ error: PERIOD_MESSAGES.read_failed });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("set_product_period action (T-092 · AC-6.3.1-03)", () => {
  const PERIOD_ID = "00000000-0000-4000-8000-0000000000aa";
  const form = (value: string | null) => {
    const data = new FormData();
    if (value !== null) data.set("period_id", value);
    return data;
  };

  it("Program Ekibi yetkisini doğrular, dönemi ve sürümü iletir, inceleme sayfasını yeniler", async () => {
    await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, form(PERIOD_ID))).resolves.toEqual({
      success: true,
    });
    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(schema).toHaveBeenCalledExactlyOnceWith("marketplace");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_product_period", {
      p_product_id: PRODUCT_ID,
      p_period_id: PERIOD_ID,
      p_expected_updated_at: UPDATED_AT,
    });
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/review/${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:dictionaries");
  });

  it("boş seçim dönemi boşaltır (p_period_id null)", async () => {
    await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, form(""))).resolves.toEqual({
      success: true,
    });
    expect(rpc).toHaveBeenCalledWith(
      "set_product_period",
      expect.objectContaining({ p_period_id: null }),
    );
  });

  it("alan yoksa ya da kimlik geçersizse RPC çağrılmaz", async () => {
    for (const value of [null, "2026 Güz", "1; drop table"]) {
      await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, form(value))).resolves.toEqual({
        error: PERIOD_MESSAGES.invalid,
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("yetki hatasında RPC çağrılmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi"));
    await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, form(PERIOD_ID))).rejects.toThrow(
      "Program Ekibi",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sürüm uyuşmazsa ya da ürün silinmişse (null) çakışma mesajı, sayfa yenilenmez", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, form(PERIOD_ID))).resolves.toEqual({
      error: PERIOD_MESSAGES.changed,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("hata kodlarını mesaja çevirir; iç hata metnini göstermez", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "x" } });
    await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, form(PERIOD_ID))).resolves.toEqual({
      error: PERIOD_MESSAGES.no_access,
    });
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "23503", hint: "period_not_found", message: "x" },
    });
    await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, form(PERIOD_ID))).resolves.toEqual({
      error: PERIOD_MESSAGES.period_gone,
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "iç hata" } });
    await expect(set_product_period(PRODUCT_ID, UPDATED_AT, {}, form(PERIOD_ID))).resolves.toEqual({
      error: PERIOD_MESSAGES.failed,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
