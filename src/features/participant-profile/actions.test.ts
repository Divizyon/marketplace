import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const revalidatePath = vi.fn();
const updateTag = vi.fn();
const revalidateTag = vi.fn();
const updateProfileSettings = vi.fn();
const insertProfileSettings = vi.fn();
const replaceFeaturedProducts = vi.fn();
const listEligibleFeaturedProductIds = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  updateTag: (...a: unknown[]) => updateTag(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock("./rpc", () => ({
  updateProfileSettings: (...a: unknown[]) => updateProfileSettings(...a),
  insertProfileSettings: (...a: unknown[]) => insertProfileSettings(...a),
  replaceFeaturedProducts: (...a: unknown[]) => replaceFeaturedProducts(...a),
  listEligibleFeaturedProductIds: (...a: unknown[]) => listEligibleFeaturedProductIds(...a),
}));

import { SHOWCASE_TAGS } from "@/shared/cache/tags";
import {
  setFeaturedProductsAction,
  setProfileAboutAction,
  setProfileSectionAction,
} from "./actions";

const USER_ID = "00000000-0000-4000-8000-000000000001";

describe("profil kaydının ortak dalları (T-110)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    requireUser.mockResolvedValue({ id: USER_ID });
  });

  it("eşzamanlı ekleme 23505 verirse güncellemeyi bir kez daha dener", async () => {
    updateProfileSettings
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [{ user_id: USER_ID }], error: null });
    insertProfileSettings.mockResolvedValue({ error: { code: "23505" } });

    const state = await setProfileSectionAction({}, section_fd("show_periods", "false"));

    expect(state).toEqual({ success: true, section: "show_periods", visible: false });
    expect(updateProfileSettings).toHaveBeenCalledTimes(2);
  });

  it("istemciden gelen user_id yok sayılır, oturum kullanıcısı yazılır", async () => {
    updateProfileSettings.mockResolvedValue({ data: [{ user_id: USER_ID }], error: null });
    const form_data = section_fd("show_collaborators", "true");
    form_data.set("user_id", "00000000-0000-4000-8000-000000000999");

    await setProfileSectionAction({}, form_data);

    expect(updateProfileSettings).toHaveBeenCalledWith({}, USER_ID, { show_collaborators: true });
  });

  it("23505 sonrası yeniden deneme satır bulamazsa (no_row) genel hata döner", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: null });
    insertProfileSettings.mockResolvedValue({ error: { code: "23505" } });

    const state = await setProfileSectionAction({}, section_fd("show_photo", "true"));

    expect(updateProfileSettings).toHaveBeenCalledTimes(2);
    expect(state).toEqual({
      error: "Bölüm ayarı kaydedilemedi. Birazdan tekrar dene.",
      section: "show_photo",
      visible: true,
    });
    expect(console.error).toHaveBeenCalledWith(
      "[participant-profile] profiles",
      "update (retry)",
      "no_row",
    );
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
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

    const state = await setProfileSectionAction({}, section_fd("show_collaborators", "false"));

    expect(state).toEqual({
      error: "Bu ayarı yalnızca profil sahibi değiştirebilir.",
      section: "show_collaborators",
      visible: false,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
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
    expect(updateTag).not.toHaveBeenCalled();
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

    const state = await setProfileSectionAction({}, section_fd("show_collaborators", "false"));

    expect(state).toEqual({ success: true, section: "show_collaborators", visible: false });
    expect(requireUser).toHaveBeenCalledWith("/profile/settings");
    expect(updateProfileSettings).toHaveBeenCalledWith({}, USER_ID, { show_collaborators: false });
    expect(revalidatePath).toHaveBeenCalledWith("/profile/settings");
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
  });

  it("satır yoksa varsayılanlarla ve seçilen bölümle oluşturur", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: null });
    insertProfileSettings.mockResolvedValue({ error: null });

    const state = await setProfileSectionAction({}, section_fd("show_photo", "false"));

    expect(state.success).toBe(true);
    expect(insertProfileSettings).toHaveBeenCalledWith({}, USER_ID, { show_photo: false });
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
  });

  it.each([
    ["is_public", "true"],
    ["accepts_contact_requests", "true"],
    ["show_collaborators", "on"],
    ["", "false"],
  ])("geçersiz gönderim kaydedilmez (%s=%s)", async (section, visible) => {
    const state = await setProfileSectionAction({}, section_fd(section, visible));

    expect(state.error).toBeDefined();
    expect(updateProfileSettings).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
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
    expect(updateTag).not.toHaveBeenCalled();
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

describe("setProfileAboutAction (T-194 · AC-7.1.1-02)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    requireUser.mockResolvedValue({ id: USER_ID });
  });

  function about_fd(headline: string, bio: string): FormData {
    const form_data = new FormData();
    form_data.set("headline", headline);
    form_data.set("bio", bio);
    return form_data;
  }

  it("kırpılmış metni oturum kullanıcısına yazar; boş alan null olur", async () => {
    updateProfileSettings.mockResolvedValue({ data: [{ user_id: USER_ID }], error: null });
    const form_data = about_fd("  ", " Merhaba\r\ndünya ");
    form_data.set("user_id", "00000000-0000-4000-8000-000000000999");

    expect(await setProfileAboutAction({}, form_data)).toEqual({ success: true });
    expect(updateProfileSettings).toHaveBeenCalledWith({}, USER_ID, {
      headline: null,
      bio: "Merhaba\ndünya",
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/participants/${USER_ID}`);
  });

  it("sınırı aşan metin kaydedilmez, tam sınır kaydedilir", async () => {
    const state = await setProfileAboutAction({}, about_fd("a".repeat(81), "b".repeat(301)));
    expect(state.fieldErrors?.headline).toContain("80");
    expect(state.fieldErrors?.bio).toContain("300");
    expect(updateProfileSettings).not.toHaveBeenCalled();

    updateProfileSettings.mockResolvedValue({ data: [{ user_id: USER_ID }], error: null });
    expect(await setProfileAboutAction({}, about_fd("a".repeat(80), "b".repeat(300)))).toEqual({
      success: true,
    });
  });

  it("veritabanı hatası mesaj olarak döner", async () => {
    updateProfileSettings.mockResolvedValue({ data: [], error: { code: "XX000" } });
    expect((await setProfileAboutAction({}, about_fd("Animatör", ""))).error).toBeDefined();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
