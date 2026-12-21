import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPeriodAction, deletePeriodAction, updatePeriodAction } from "./actions";
import { HAS_PRODUCTS_ERROR, NO_PERMISSION_ERROR, SAVE_ERROR, STALE_ERROR } from "./errors";

const { createClient, requireProgramTeam, revalidatePath, revalidateTag, updateTag } = vi.hoisted(
  () => ({
    createClient: vi.fn(),
    requireProgramTeam: vi.fn(),
    revalidatePath: vi.fn(),
    revalidateTag: vi.fn(),
    updateTag: vi.fn(),
  }),
);

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("next/cache", () => ({ revalidatePath, revalidateTag, updateTag }));

const PERIOD_ID = "00000000-0000-4000-8000-0000000000p1";
const UPDATED_AT = "2026-12-12T10:00:00.123456+00:00";

const rpc = vi.fn();
const schema = vi.fn(() => ({ rpc }));

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const VALID = { name: " 2025 Bahar ", starts_on: "2025-02-01", ends_on: "2025-06-30" };
const TRIMMED = { name: "2025 Bahar", starts_on: "2025-02-01", ends_on: "2025-06-30" };

function dbError(code: string, hint: string | null = null, details: string | null = null) {
  return { data: null, error: { code, hint, details, message: "db" } };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema });
  rpc.mockResolvedValue({ data: "new-id", error: null });
});

describe("createPeriodAction", () => {
  it("yetkiyi önce denetler, create_period'u kırpılmış adla çağırır ve sayfaları yeniler", async () => {
    await expect(createPeriodAction({}, formData(VALID))).resolves.toEqual({ success: true });

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("create_period", {
      p_name: "2025 Bahar",
      p_starts_on: "2025-02-01",
      p_ends_on: "2025-06-30",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/review/periods");
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(updateTag).toHaveBeenCalledWith("showcase:dictionaries");
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
  });

  it("doğrulama hatasında veritabanına gitmez, girilenleri korur", async () => {
    const result = await createPeriodAction(
      {},
      formData({ name: "2025", starts_on: "2025-12-31", ends_on: "2025-01-01" }),
    );

    expect(rpc).not.toHaveBeenCalled();
    expect(result).toEqual({
      values: { name: "2025", starts_on: "2025-12-31", ends_on: "2025-01-01" },
      fieldErrors: { ends_on: "Bitiş tarihi başlangıçtan önce olamaz." },
    });
  });

  it("yetkisiz kullanıcıyı RPC'den önce durdurur", async () => {
    requireProgramTeam.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(createPeriodAction({}, formData(VALID))).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("aynı ad (23505) ad alanına hata yazar", async () => {
    rpc.mockResolvedValue(dbError("23505", "duplicate_name"));
    await expect(createPeriodAction({}, formData(VALID))).resolves.toEqual({
      values: TRIMMED,
      fieldErrors: { name: "“2025 Bahar” adında bir dönem zaten var." },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("tarih çakışması (23P01) çakışan dönemin adını gösterir", async () => {
    rpc.mockResolvedValue(dbError("23P01", "period_overlap", "2025"));
    await expect(createPeriodAction({}, formData(VALID))).resolves.toEqual({
      values: TRIMMED,
      fieldErrors: { starts_on: "Tarih aralığı “2025” dönemiyle çakışıyor." },
    });
  });

  it("çakışmada dönem adı gelmezse genel mesaj verir", async () => {
    rpc.mockResolvedValue(dbError("23P01", "period_overlap"));
    const result = await createPeriodAction({}, formData(VALID));
    expect(result.fieldErrors).toEqual({
      starts_on: "Tarih aralığı başka bir dönemle çakışıyor.",
    });
  });

  it("veritabanının ad ve tarih sırası hatalarını alana çevirir", async () => {
    rpc.mockResolvedValueOnce(dbError("22023", "name_length"));
    expect((await createPeriodAction({}, formData(VALID))).fieldErrors).toEqual({
      name: "Dönem adı 1–50 karakter olmalı.",
    });

    rpc.mockResolvedValueOnce(dbError("22023", "date_order"));
    expect((await createPeriodAction({}, formData(VALID))).fieldErrors).toEqual({
      ends_on: "Bitiş tarihi başlangıçtan önce olamaz.",
    });
  });

  it("yetki hatasını (42501) ve beklenmeyen hatayı genel mesaja çevirir", async () => {
    rpc.mockResolvedValueOnce(dbError("42501", "program_team_required"));
    expect((await createPeriodAction({}, formData(VALID))).error).toBe(NO_PERMISSION_ERROR);

    rpc.mockResolvedValueOnce(dbError("XX000"));
    expect((await createPeriodAction({}, formData(VALID))).error).toBe(SAVE_ERROR);
    expect(console.error).toHaveBeenCalled();
  });
});

describe("updatePeriodAction", () => {
  it("update_period'u okunan sürümle çağırır", async () => {
    rpc.mockResolvedValue({ data: "2026-12-12T11:00:00+00:00", error: null });

    await expect(updatePeriodAction(PERIOD_ID, UPDATED_AT, {}, formData(VALID))).resolves.toEqual({
      success: true,
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("update_period", {
      p_id: PERIOD_ID,
      p_name: "2025 Bahar",
      p_starts_on: "2025-02-01",
      p_ends_on: "2025-06-30",
      p_expected_updated_at: UPDATED_AT,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/review/periods");
    expect(updateTag).toHaveBeenCalledWith("showcase:dictionaries");
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
  });

  it("null dönerse (başkası değiştirdi ya da silindi) yenileme ister", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(updatePeriodAction(PERIOD_ID, UPDATED_AT, {}, formData(VALID))).resolves.toEqual({
      values: TRIMMED,
      error: STALE_ERROR,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("çakışmayı (23P01) alan hatasına çevirir", async () => {
    rpc.mockResolvedValue(dbError("23P01", "period_overlap", "2026 Güz"));
    const result = await updatePeriodAction(PERIOD_ID, UPDATED_AT, {}, formData(VALID));
    expect(result.fieldErrors).toEqual({
      starts_on: "Tarih aralığı “2026 Güz” dönemiyle çakışıyor.",
    });
  });
});

describe("deletePeriodAction", () => {
  it("delete_period'u okunan sürümle çağırır ve sayfaları yeniler", async () => {
    rpc.mockResolvedValue({ data: true, error: null });

    await expect(deletePeriodAction(PERIOD_ID, UPDATED_AT)).resolves.toEqual({
      success: true,
    });
    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("delete_period", {
      p_id: PERIOD_ID,
      p_expected_updated_at: UPDATED_AT,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(updateTag).toHaveBeenCalledWith("showcase:dictionaries");
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
  });

  it("ürünü olan dönemde (23503) silinemez der", async () => {
    rpc.mockResolvedValue(dbError("23503", "period_has_products"));
    await expect(deletePeriodAction(PERIOD_ID, UPDATED_AT)).resolves.toEqual({
      error: HAS_PRODUCTS_ERROR,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("null dönerse yenileme ister; yetki hatasını çevirir", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await deletePeriodAction(PERIOD_ID, UPDATED_AT)).toEqual({ error: STALE_ERROR });

    rpc.mockResolvedValueOnce(dbError("42501", "program_team_required"));
    expect(await deletePeriodAction(PERIOD_ID, UPDATED_AT)).toEqual({
      error: NO_PERMISSION_ERROR,
    });
  });
});
