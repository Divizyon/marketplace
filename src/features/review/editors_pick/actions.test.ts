import { beforeEach, describe, expect, it, vi } from "vitest";
import { set_editors_pick } from "./actions";

const { createClient, requireProgramTeam, revalidatePath, revalidateTag, updateTag, rpc } =
  vi.hoisted(() => {
    const rpc = vi.fn();
    return {
      rpc,
      createClient: vi.fn(async () => ({ schema: vi.fn(() => ({ rpc })) })),
      requireProgramTeam: vi.fn(),
      revalidatePath: vi.fn(),
      revalidateTag: vi.fn(),
      updateTag: vi.fn(),
    };
  });

vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("next/cache", () => ({ revalidatePath, revalidateTag, updateTag }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000137";

function form(value?: string) {
  const data = new FormData();
  if (value !== undefined) data.set("is_editors_pick", value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  requireProgramTeam.mockResolvedValue(undefined);
});

describe("set_editors_pick (T-137)", () => {
  it("Program Ekibi yetkisini doğrular, değeri iletir, inceleme sayfasını ve vitrini yeniler", async () => {
    rpc.mockResolvedValue({ data: true, error: null });

    await expect(set_editors_pick(PRODUCT_ID, {}, form("true"))).resolves.toEqual({
      success: true,
    });
    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_product_editors_pick", {
      p_product_id: PRODUCT_ID,
      p_is_pick: true,
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/review/${PRODUCT_ID}`);
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
  });

  it("yetki hatasında yazmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi"));
    await expect(set_editors_pick(PRODUCT_ID, {}, form("true"))).rejects.toThrow("Program Ekibi");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("boş ya da geçersiz değeri reddeder", async () => {
    await expect(set_editors_pick(PRODUCT_ID, {}, form())).resolves.toEqual({
      error: "Evet ya da Hayır seçin.",
    });
    await expect(set_editors_pick(PRODUCT_ID, {}, form("belki"))).resolves.toEqual({
      error: "Evet ya da Hayır seçin.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("Yayında olmayan üründe (null) hata verir, sayfayı yenilemez", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(set_editors_pick(PRODUCT_ID, {}, form("true"))).resolves.toEqual({
      error: "Yalnız Yayında ürün işaretlenebilir. Sayfayı yenileyip tekrar deneyin.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("veritabanı yetki hatasını ve diğer hataları ayırır", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "x" } });
    await expect(set_editors_pick(PRODUCT_ID, {}, form("false"))).resolves.toEqual({
      error: "Editörün seçimi işaretini değiştirme yetkiniz yok.",
    });

    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42P01", message: "yok" } });
    await expect(set_editors_pick(PRODUCT_ID, {}, form("false"))).resolves.toEqual({
      error: "Editörün seçimi işareti kaydedilemedi. Lütfen tekrar deneyin.",
    });
  });
});
