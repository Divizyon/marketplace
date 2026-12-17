import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const revalidatePath = vi.fn();
const updateProfileSettings = vi.fn();
const insertProfileSettings = vi.fn();
const insertHiddenProduct = vi.fn();
const deleteHiddenProduct = vi.fn();
const isProductMember = vi.fn();
const replaceFeaturedProducts = vi.fn();
const listEligibleFeaturedProductIds = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock("@/lib/auth/permissions", () => ({
  isProductMember: (...a: unknown[]) => isProductMember(...a),
}));
vi.mock("./rpc", () => ({
  updateProfileSettings: (...a: unknown[]) => updateProfileSettings(...a),
  insertProfileSettings: (...a: unknown[]) => insertProfileSettings(...a),
  insertHiddenProduct: (...a: unknown[]) => insertHiddenProduct(...a),
  deleteHiddenProduct: (...a: unknown[]) => deleteHiddenProduct(...a),
  replaceFeaturedProducts: (...a: unknown[]) => replaceFeaturedProducts(...a),
  listEligibleFeaturedProductIds: (...a: unknown[]) => listEligibleFeaturedProductIds(...a),
}));

import {
  setFeaturedProductsAction,
  setProductHiddenAction,
  setProfileSectionAction,
  setProfileVisibilityAction,
} from "./actions";

const USER_ID = "00000000-0000-4000-8000-000000000001";

function fd(value: string, extra?: Record<string, string>): FormData {
  const form_data = new FormData();
  form_data.set("is_public", value);
  for (const [k, v] of Object.entries(extra ?? {})) form_data.set(k, v);
  return form_data;
}

describe("setProfileVisibilityAction (T-109)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    requireUser.mockResolvedValue({ id: USER_ID });
  });

  it("oturum kontrolü ayarlar adresiyle yapılır", async () => {
    updateProfileSettings.mockResolvedValue({ data: [{ is_public: true }], error: null });
    await setProfileVisibilityAction({}, fd("true"));
    expect(requireUser).toHaveBeenCalledWith("/profile/settings");
  });

  it("satır varsa günceller, eklemez ve sayfayı yeniler (AC-7.2.1-04)", async () => {
    updateProfileSettings.mockResolvedValue({ data: [{ is_public: true }], error: null });

    const state = await setProfileVisibilityAction({}, fd("true"));

    expect(state).toEqual({ success: true, is_public: true });
    expect(updateProfileSettings).toHaveBeenCalledWith({}, USER_ID, { is_public: true });
    expect(insertProfileSettings).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/profile/settings");
  });

  it("satır yoksa varsayılanlarla oluşturur", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: null });
    insertProfileSettings.mockResolvedValue({ error: null });

    const state = await setProfileVisibilityAction({}, fd("true"));

    expect(state).toEqual({ success: true, is_public: true });
    expect(insertProfileSettings).toHaveBeenCalledWith({}, USER_ID, { is_public: true });
  });

  it("eşzamanlı ekleme 23505 verirse güncellemeyi bir kez daha dener", async () => {
    updateProfileSettings
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [{ is_public: false }], error: null });
    insertProfileSettings.mockResolvedValue({ error: { code: "23505" } });

    const state = await setProfileVisibilityAction({}, fd("false"));

    expect(state).toEqual({ success: true, is_public: false });
    expect(updateProfileSettings).toHaveBeenCalledTimes(2);
  });

  it("istemciden gelen user_id yok sayılır, oturum kullanıcısı yazılır", async () => {
    updateProfileSettings.mockResolvedValue({ data: [{ is_public: true }], error: null });
    const other = "00000000-0000-4000-8000-000000000999";

    await setProfileVisibilityAction({}, fd("true", { user_id: other }));

    expect(updateProfileSettings).toHaveBeenCalledWith({}, USER_ID, { is_public: true });
  });

  it("geçersiz değer kaydedilmez", async () => {
    const state = await setProfileVisibilityAction({}, fd("on"));

    expect(state.error).toBeDefined();
    expect(updateProfileSettings).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("RLS reddi (42501) yetki hatası olarak döner (AC-7.2.1-01)", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: { code: "42501" } });

    const state = await setProfileVisibilityAction({}, fd("true"));

    expect(state).toEqual({
      error: "Bu ayarı yalnızca profil sahibi değiştirebilir.",
      is_public: true,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("veritabanı hatasında genel hata döner, sayfa yenilenmez", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: null });
    insertProfileSettings.mockResolvedValue({ error: { code: "XX000" } });

    const state = await setProfileVisibilityAction({}, fd("false"));

    expect(state.error).toBe("Profil görünürlüğü kaydedilemedi. Birazdan tekrar dene.");
    expect(state.is_public).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("profil kaydının hata dalları (T-109/T-110 ortak)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    requireUser.mockResolvedValue({ id: USER_ID });
  });

  it("23505 sonrası yeniden deneme satır bulamazsa (no_row) genel hata döner", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: null });
    insertProfileSettings.mockResolvedValue({ error: { code: "23505" } });

    const state = await setProfileVisibilityAction({}, fd("true"));

    expect(updateProfileSettings).toHaveBeenCalledTimes(2);
    expect(state).toEqual({
      error: "Profil görünürlüğü kaydedilemedi. Birazdan tekrar dene.",
      is_public: true,
    });
    expect(console.error).toHaveBeenCalledWith(
      "[participant-profile] profiles",
      "update (retry)",
      "no_row",
    );
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("yeniden deneme güncellemesi hata verirse genel hata döner", async () => {
    updateProfileSettings
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: { code: "XX000" } });
    insertProfileSettings.mockResolvedValue({ error: { code: "23505" } });

    const state = await setProfileSectionAction({}, section_fd("show_photo", "false"));

    expect(state.error).toBe("Bölüm ayarı kaydedilemedi. Birazdan tekrar dene.");
  });

  it("eklemede RLS reddi (42501) yetki hatası olarak döner", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: null });
    insertProfileSettings.mockResolvedValue({ error: { code: "42501" } });

    const state = await setProfileSectionAction({}, section_fd("show_badges", "false"));

    expect(state).toEqual({
      error: "Bu ayarı yalnızca profil sahibi değiştirebilir.",
      section: "show_badges",
      visible: false,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("bölüm kaydında veritabanı hatası genel hata döner", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: { code: "XX000" } });

    const state = await setProfileSectionAction({}, section_fd("show_timeline", "true"));

    expect(state).toEqual({
      error: "Bölüm ayarı kaydedilemedi. Birazdan tekrar dene.",
      section: "show_timeline",
      visible: true,
    });
    expect(insertProfileSettings).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

function section_fd(section: string, visible: string): FormData {
  const form_data = new FormData();
  form_data.set("section", section);
  form_data.set("visible", visible);
  return form_data;
}

describe("setProfileSectionAction (T-110)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    requireUser.mockResolvedValue({ id: USER_ID });
  });

  it("yalnız seçilen bölümü günceller (AC-7.2.2-01/04)", async () => {
    updateProfileSettings.mockResolvedValue({ data: [{ user_id: USER_ID }], error: null });

    const state = await setProfileSectionAction({}, section_fd("show_badges", "false"));

    expect(state).toEqual({ success: true, section: "show_badges", visible: false });
    expect(requireUser).toHaveBeenCalledWith("/profile/settings");
    expect(updateProfileSettings).toHaveBeenCalledWith({}, USER_ID, { show_badges: false });
    expect(revalidatePath).toHaveBeenCalledWith("/profile/settings");
  });

  it("satır yoksa varsayılanlarla ve seçilen bölümle oluşturur", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: null });
    insertProfileSettings.mockResolvedValue({ error: null });

    const state = await setProfileSectionAction({}, section_fd("show_photo", "false"));

    expect(state.success).toBe(true);
    expect(insertProfileSettings).toHaveBeenCalledWith({}, USER_ID, { show_photo: false });
  });

  it.each([
    ["is_public", "true"],
    ["accepts_contact_requests", "true"],
    ["show_badges", "on"],
    ["", "false"],
  ])("geçersiz gönderim kaydedilmez (%s=%s)", async (section, visible) => {
    const state = await setProfileSectionAction({}, section_fd(section, visible));

    expect(state.error).toBeDefined();
    expect(updateProfileSettings).not.toHaveBeenCalled();
  });

  it("RLS reddi yetki hatası olarak döner", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: { code: "42501" } });

    const state = await setProfileSectionAction({}, section_fd("show_timeline", "false"));

    expect(state).toEqual({
      error: "Bu ayarı yalnızca profil sahibi değiştirebilir.",
      section: "show_timeline",
      visible: false,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

const PRODUCT_ID = "00000000-0000-4000-8000-0000000000a1";

function product_fd(product_id: string, hidden: string): FormData {
  const form_data = new FormData();
  form_data.set("product_id", product_id);
  form_data.set("hidden", hidden);
  return form_data;
}

describe("setProductHiddenAction (T-110)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    requireUser.mockResolvedValue({ id: USER_ID });
    isProductMember.mockResolvedValue(true);
  });

  it("işaretlenince üyelik kontrol edilir ve satır eklenir (AC-7.2.2-02)", async () => {
    insertHiddenProduct.mockResolvedValue({ error: null });

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "true"));

    expect(state).toEqual({ success: true, product_id: PRODUCT_ID, hidden: true });
    expect(isProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(insertHiddenProduct).toHaveBeenCalledWith({}, USER_ID, PRODUCT_ID);
    expect(revalidatePath).toHaveBeenCalledWith("/profile/settings");
  });

  it("kaldırılınca satır silinir", async () => {
    deleteHiddenProduct.mockResolvedValue({ error: null });

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "false"));

    expect(state).toEqual({ success: true, product_id: PRODUCT_ID, hidden: false });
    expect(deleteHiddenProduct).toHaveBeenCalledWith({}, USER_ID, PRODUCT_ID);
    expect(insertHiddenProduct).not.toHaveBeenCalled();
  });

  it("zaten işaretliyse (23505) başarı döner: mükerrer tıklama mükerrer kayıt oluşturmaz", async () => {
    insertHiddenProduct.mockResolvedValue({ error: { code: "23505" } });

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "true"));

    expect(state.success).toBe(true);
  });

  it("üye değilse kaydetmez", async () => {
    isProductMember.mockResolvedValue(false);

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "true"));

    expect(state.error).toBe("Bu ürünün ekibinde değilsin. Sayfayı yenileyip tekrar dene.");
    expect(insertHiddenProduct).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("üyelik yabancı anahtar hatası (23503) üye değil hatası olarak döner", async () => {
    insertHiddenProduct.mockResolvedValue({ error: { code: "23503" } });

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "true"));

    expect(state.error).toBe("Bu ürünün ekibinde değilsin. Sayfayı yenileyip tekrar dene.");
  });

  it("üyelik kontrolü hata verirse genel hata döner", async () => {
    isProductMember.mockRejectedValue(new Error("x"));

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "true"));

    expect(state.error).toBe("Ürün ayarı kaydedilemedi. Birazdan tekrar dene.");
    expect(insertHiddenProduct).not.toHaveBeenCalled();
  });

  it.each([
    ["not-a-uuid", "true"],
    [PRODUCT_ID, "on"],
    ["", "false"],
  ])("geçersiz gönderim kaydedilmez (%s, %s)", async (product_id, hidden) => {
    const state = await setProductHiddenAction({}, product_fd(product_id, hidden));

    expect(state.error).toBeDefined();
    expect(insertHiddenProduct).not.toHaveBeenCalled();
    expect(deleteHiddenProduct).not.toHaveBeenCalled();
  });

  it("eklemede RLS reddi (42501) yetki hatası olarak döner", async () => {
    insertHiddenProduct.mockResolvedValue({ error: { code: "42501" } });

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "true"));

    expect(state).toEqual({
      error: "Bu ayarı yalnızca profil sahibi değiştirebilir.",
      product_id: PRODUCT_ID,
      hidden: true,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("eklemede veritabanı hatası genel hata döner", async () => {
    insertHiddenProduct.mockResolvedValue({ error: { code: "XX000" } });

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "true"));

    expect(state.error).toBe("Ürün ayarı kaydedilemedi. Birazdan tekrar dene.");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["42501", "Bu ayarı yalnızca profil sahibi değiştirebilir."],
    ["XX000", "Ürün ayarı kaydedilemedi. Birazdan tekrar dene."],
  ])("silmede %s hatası kullanıcıya doğru mesajla döner", async (code, message) => {
    deleteHiddenProduct.mockResolvedValue({ error: { code } });

    const state = await setProductHiddenAction({}, product_fd(PRODUCT_ID, "false"));

    expect(state).toEqual({ error: message, product_id: PRODUCT_ID, hidden: false });
    expect(isProductMember).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  // product_members'a yazılmadığını rpc.test.ts kanıtlar; burada yalnız kimin satırının yazıldığı.
  it("istemciden gelen user_id yok sayılır, oturum kullanıcısının satırı silinir", async () => {
    deleteHiddenProduct.mockResolvedValue({ error: null });
    const form_data = product_fd(PRODUCT_ID, "false");
    form_data.set("user_id", "00000000-0000-4000-8000-000000000999");

    await setProductHiddenAction({}, form_data);

    expect(deleteHiddenProduct).toHaveBeenCalledWith({}, USER_ID, PRODUCT_ID);
  });
});

describe("setFeaturedProductsAction (T-111 · AC-7.1.1-04)", () => {
  const A = "00000000-0000-4000-8000-0000000000a1";
  const B = "00000000-0000-4000-8000-0000000000a2";

  function featured(values: Record<string, string>): FormData {
    const form_data = new FormData();
    for (const [k, v] of Object.entries(values)) form_data.set(k, v);
    return form_data;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    requireUser.mockResolvedValue({ id: USER_ID });
    listEligibleFeaturedProductIds.mockResolvedValue({ data: [A, B], error: null });
    replaceFeaturedProducts.mockResolvedValue({ error: null });
  });

  it("seçimi sırasıyla kaydeder ve ayarlar ile profil sayfasını yeniler", async () => {
    const state = await setFeaturedProductsAction({}, featured({ featured_1: B, featured_2: A }));

    expect(requireUser).toHaveBeenCalledWith("/profile/settings");
    expect(listEligibleFeaturedProductIds).toHaveBeenCalledWith({}, USER_ID, [B, A]);
    expect(replaceFeaturedProducts).toHaveBeenCalledWith({}, USER_ID, [B, A]);
    expect(state).toEqual({ success: true, product_ids: [B, A] });
    expect(revalidatePath).toHaveBeenCalledWith("/profile/settings");
    expect(revalidatePath).toHaveBeenCalledWith(`/participants/${USER_ID}`);
  });

  it("boş seçim öne çıkanları kaldırır; uygunluk sorgusu yapılmaz", async () => {
    const state = await setFeaturedProductsAction({}, featured({}));
    expect(listEligibleFeaturedProductIds).not.toHaveBeenCalled();
    expect(replaceFeaturedProducts).toHaveBeenCalledWith({}, USER_ID, []);
    expect(state.success).toBe(true);
  });

  it("öne çıkarılamayan ürün (üye değil, Yayında değil ya da gizli) kaydedilmez", async () => {
    listEligibleFeaturedProductIds.mockResolvedValue({ data: [A], error: null });
    const state = await setFeaturedProductsAction({}, featured({ featured_1: A, featured_2: B }));
    expect(replaceFeaturedProducts).not.toHaveBeenCalled();
    expect(state.error).toMatch(/öne çıkarılamıyor/);
  });

  it("geçersiz giriş kaydedilmez", async () => {
    const state = await setFeaturedProductsAction({}, featured({ featured_1: A, featured_2: A }));
    expect(listEligibleFeaturedProductIds).not.toHaveBeenCalled();
    expect(replaceFeaturedProducts).not.toHaveBeenCalled();
    expect(state.error).toBeTruthy();
  });

  it("RLS reddi (42501) sahiplik hatası olarak döner", async () => {
    replaceFeaturedProducts.mockResolvedValue({ error: { code: "42501" } });
    const state = await setFeaturedProductsAction({}, featured({ featured_1: A }));
    expect(state.error).toMatch(/profil sahibi/);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("okuma hatasında genel hata döner", async () => {
    listEligibleFeaturedProductIds.mockResolvedValue({ data: [], error: { code: "XX000" } });
    const state = await setFeaturedProductsAction({}, featured({ featured_1: A }));
    expect(replaceFeaturedProducts).not.toHaveBeenCalled();
    expect(state.error).toMatch(/kaydedilemedi/);
  });
});
