import { beforeEach, describe, expect, it, vi } from "vitest";
import { SHOWCASE_TAGS } from "@/shared/cache/tags";
import { fillProductMissingInfoAction } from "./actions";
import {
  AT_LEAST_ONE_FIELD_ERROR,
  FILL_MISSING_INFO_RESULT_CODES,
  formatFillMissingInfoResultMessage,
  PERIOD_NOT_FOUND_ERROR,
} from "./types";

const { createClient, requireProgramTeam, revalidatePath, updateTag, revalidateTag } = vi.hoisted(
  () => ({
    createClient: vi.fn(),
    requireProgramTeam: vi.fn(),
    revalidatePath: vi.fn(),
    updateTag: vi.fn(),
    revalidateTag: vi.fn(),
  }),
);

vi.mock("server-only", () => ({}));
const { is_current_period, listPastPeriodProductIdsRpc } = vi.hoisted(() => ({
  is_current_period: vi.fn(),
  listPastPeriodProductIdsRpc: vi.fn(),
}));
vi.mock("../product_period/current_period", () => ({ is_current_period }));
vi.mock("../past-products/rpc", () => ({ listPastPeriodProductIdsRpc }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("next/cache", () => ({ revalidatePath, updateTag, revalidateTag }));

const PRODUCT_1 = "00000000-0000-4000-8000-000000000001";
const PRODUCT_2 = "00000000-0000-4000-8000-000000000002";
const TEAM_ID = "00000000-0000-4000-8000-0000000000aa";
const PERIOD_ID = "00000000-0000-4000-8000-0000000000b1";
const UPDATED_AT = "2026-12-11T08:00:00.123456+00:00";

const rpc = vi.fn();
const schema = vi.fn(() => ({ rpc }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema });
  is_current_period.mockResolvedValue({ ok: true, data: false });
  listPastPeriodProductIdsRpc.mockResolvedValue({ data: [], error: null });
  rpc.mockResolvedValue({
    data: [{ product_id: PRODUCT_1, result: "updated", updated_at: UPDATED_AT }],
    error: null,
  });
});

describe("fillProductMissingInfoAction", () => {
  it("tekli atamada RPC'yi çağırır, sonucu Türkçe mesaja çevirir ve rotaları yeniler", async () => {
    const result = await fillProductMissingInfoAction({
      product_ids: [PRODUCT_1],
      team_id: TEAM_ID,
      sprint_id: 7,
      maturity: null,
    });

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(schema).toHaveBeenCalledExactlyOnceWith("marketplace");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("fill_product_missing_info", {
      p_product_ids: [PRODUCT_1],
      p_team_id: TEAM_ID,
      p_sprint_id: 7,
    });
    expect(result).toEqual({
      ok: true,
      data: {
        results: [
          {
            product_id: PRODUCT_1,
            result: "updated",
            message: formatFillMissingInfoResultMessage("updated"),
            updated_at: UPDATED_AT,
          },
        ],
        updated_count: 1,
        unchanged_count: 0,
        skipped_count: 0,
      },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/(program)/review", "layout");
    expect(revalidatePath).toHaveBeenCalledWith("/review/published");
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/[slug]", "page");
    expect(revalidatePath).toHaveBeenCalledWith(`/review/${PRODUCT_1}`);
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_1}`);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.collections);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.dictionaries);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.productById(PRODUCT_1));
  });

  it("toplu atamada tüm 6 sonuç kodunu doğru sayar ve Türkçe mesajlarla döner", async () => {
    const rows = FILL_MISSING_INFO_RESULT_CODES.map((code, index) => ({
      product_id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      result: code,
      updated_at: code === "not_found" ? null : UPDATED_AT,
    }));
    rpc.mockResolvedValueOnce({ data: rows, error: null });

    const result = await fillProductMissingInfoAction({
      product_ids: rows.map((r) => r.product_id),
      maturity: "live",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.updated_count).toBe(1);
    expect(result.data.unchanged_count).toBe(1);
    expect(result.data.skipped_count).toBe(4);
    expect(result.data.results).toEqual(
      rows.map((r) => ({
        product_id: r.product_id,
        result: r.result,
        message: formatFillMissingInfoResultMessage(r.result),
        updated_at: r.updated_at,
      })),
    );
  });

  it("güncellenen ürün yoksa revalidatePath çağırmaz", async () => {
    rpc.mockResolvedValueOnce({
      data: [{ product_id: PRODUCT_1, result: "unchanged", updated_at: UPDATED_AT }],
      error: null,
    });

    const result = await fillProductMissingInfoAction({
      product_ids: [PRODUCT_1],
      team_id: TEAM_ID,
    });

    expect(result.ok).toBe(true);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("yetki kontrolü düşerse DB'ye gitmez", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Bu sayfa yalnızca Program Ekibine açıktır."));

    await expect(
      fillProductMissingInfoAction({ product_ids: [PRODUCT_1], team_id: TEAM_ID }),
    ).rejects.toThrow("Bu sayfa yalnızca Program Ekibine açıktır.");
    expect(createClient).not.toHaveBeenCalled();
  });

  it("geçersiz girdide RPC çağırmaz", async () => {
    const result = await fillProductMissingInfoAction({
      product_ids: [PRODUCT_1],
    });

    expect(result).toEqual({ ok: false, error: AT_LEAST_ONE_FIELD_ERROR });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("toplu dönem atamasında p_period_id gönderir, boş alanları göndermez (AC-5.2.3-01)", async () => {
    rpc.mockResolvedValueOnce({
      data: [
        { product_id: PRODUCT_1, result: "updated", updated_at: UPDATED_AT },
        { product_id: PRODUCT_2, result: "unchanged", updated_at: UPDATED_AT },
      ],
      error: null,
    });

    const result = await fillProductMissingInfoAction({
      product_ids: [PRODUCT_1, PRODUCT_2],
      team_id: null,
      sprint_id: null,
      maturity: null,
      period_id: PERIOD_ID,
    });

    expect(rpc).toHaveBeenCalledExactlyOnceWith("fill_product_missing_info", {
      p_product_ids: [PRODUCT_1, PRODUCT_2],
      p_period_id: PERIOD_ID,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.updated_count).toBe(1);
    expect(result.data.unchanged_count).toBe(1);
    expect(revalidatePath).toHaveBeenCalledWith(`/review/${PRODUCT_1}`);
    expect(revalidatePath).not.toHaveBeenCalledWith(`/review/${PRODUCT_2}`);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.collections);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.dictionaries);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.productById(PRODUCT_1));
    expect(updateTag).not.toHaveBeenCalledWith(SHOWCASE_TAGS.productById(PRODUCT_2));
  });

  it("23503 (silinmiş ya da olmayan dönem) anlaşılır mesaja çevrilir, rotalar yenilenmez", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: "23503",
        message: "dönem bulunamadı ya da silinmiş",
        hint: "period_not_found",
      },
    });

    expect(
      await fillProductMissingInfoAction({ product_ids: [PRODUCT_1], period_id: PERIOD_ID }),
    ).toEqual({ ok: false, error: PERIOD_NOT_FOUND_ERROR });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("geçmiş işaretli ürüne güncel dönemi veritabanı kuralı olmadan da atamaz (T-173)", async () => {
    is_current_period.mockResolvedValueOnce({ ok: true, data: true });
    listPastPeriodProductIdsRpc.mockResolvedValueOnce({ data: [PRODUCT_2], error: null });

    expect(
      await fillProductMissingInfoAction({
        product_ids: [PRODUCT_1, PRODUCT_2],
        period_id: PERIOD_ID,
      }),
    ).toEqual({
      ok: false,
      error: "Güncel dönemdeki ürün geçmiş dönem ürünü olarak işaretlenemez",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("güncel dönem kuralı toplu atamayı durdurursa ortak hata mesajı gösterilir", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "22023", hint: "current_period_past", message: "dönem kuralı" },
    });

    expect(
      await fillProductMissingInfoAction({ product_ids: [PRODUCT_1], period_id: PERIOD_ID }),
    ).toEqual({
      ok: false,
      error: "Güncel dönemdeki ürün geçmiş dönem ürünü olarak işaretlenemez",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("22023 'en az bir alan' mesajı ekip hatasıyla karışmaz", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: "22023",
        message: "en az bir alan gerekli: ekip, sprint, olgunluk ya da dönem",
      },
    });

    expect(
      await fillProductMissingInfoAction({ product_ids: [PRODUCT_1], team_id: TEAM_ID }),
    ).toEqual({ ok: false, error: AT_LEAST_ONE_FIELD_ERROR });
  });

  it("ortak RPC hata kodlarını (42501, 23514, 22023) anlaşılır Türkçe mesajlara çevirir", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", message: "Program Ekibi yazma yetkisi gerekli" },
    });
    expect(
      await fillProductMissingInfoAction({ product_ids: [PRODUCT_1], team_id: TEAM_ID }),
    ).toEqual({
      ok: false,
      error: "Bu işlem için Program Ekibi yazma yetkisi gereklidir.",
    });

    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "23514", message: "sprint henüz başlamadı" },
    });
    expect(await fillProductMissingInfoAction({ product_ids: [PRODUCT_1], sprint_id: 99 })).toEqual(
      {
        ok: false,
        error: "Seçilen sprint bulunamadı ya da henüz başlamamış.",
      },
    );

    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "22023", message: "ekip bulunamadı" },
    });
    expect(
      await fillProductMissingInfoAction({ product_ids: [PRODUCT_2], team_id: TEAM_ID }),
    ).toEqual({
      ok: false,
      error: "Seçilen ekip bulunamadı.",
    });
  });
});
