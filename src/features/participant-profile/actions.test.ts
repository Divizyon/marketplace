import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const revalidatePath = vi.fn();
const updateProfileVisibility = vi.fn();
const insertProfileVisibility = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock("./rpc", () => ({
  updateProfileVisibility: (...a: unknown[]) => updateProfileVisibility(...a),
  insertProfileVisibility: (...a: unknown[]) => insertProfileVisibility(...a),
}));

import { setProfileVisibilityAction } from "./actions";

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
    updateProfileVisibility.mockResolvedValue({ data: [{ is_public: true }], error: null });
    await setProfileVisibilityAction({}, fd("true"));
    expect(requireUser).toHaveBeenCalledWith("/profile/settings");
  });

  it("satır varsa günceller, eklemez ve sayfayı yeniler (AC-7.2.1-04)", async () => {
    updateProfileVisibility.mockResolvedValue({ data: [{ is_public: true }], error: null });

    const state = await setProfileVisibilityAction({}, fd("true"));

    expect(state).toEqual({ success: true, is_public: true });
    expect(updateProfileVisibility).toHaveBeenCalledWith({}, USER_ID, true);
    expect(insertProfileVisibility).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/profile/settings");
  });

  it("satır yoksa varsayılanlarla oluşturur", async () => {
    updateProfileVisibility.mockResolvedValue({ data: [], error: null });
    insertProfileVisibility.mockResolvedValue({ error: null });

    const state = await setProfileVisibilityAction({}, fd("true"));

    expect(state).toEqual({ success: true, is_public: true });
    expect(insertProfileVisibility).toHaveBeenCalledWith({}, USER_ID, true);
  });

  it("eşzamanlı ekleme 23505 verirse güncellemeyi bir kez daha dener", async () => {
    updateProfileVisibility
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [{ is_public: false }], error: null });
    insertProfileVisibility.mockResolvedValue({ error: { code: "23505" } });

    const state = await setProfileVisibilityAction({}, fd("false"));

    expect(state).toEqual({ success: true, is_public: false });
    expect(updateProfileVisibility).toHaveBeenCalledTimes(2);
  });

  it("istemciden gelen user_id yok sayılır, oturum kullanıcısı yazılır", async () => {
    updateProfileVisibility.mockResolvedValue({ data: [{ is_public: true }], error: null });
    const other = "00000000-0000-4000-8000-000000000999";

    await setProfileVisibilityAction({}, fd("true", { user_id: other }));

    expect(updateProfileVisibility).toHaveBeenCalledWith({}, USER_ID, true);
  });

  it("geçersiz değer kaydedilmez", async () => {
    const state = await setProfileVisibilityAction({}, fd("on"));

    expect(state.error).toBeDefined();
    expect(updateProfileVisibility).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("RLS reddi (42501) yetki hatası olarak döner (AC-7.2.1-01)", async () => {
    updateProfileVisibility.mockResolvedValue({ data: [], error: { code: "42501" } });

    const state = await setProfileVisibilityAction({}, fd("true"));

    expect(state).toEqual({
      error: "Bu ayarı yalnızca profil sahibi değiştirebilir.",
      is_public: true,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("veritabanı hatasında genel hata döner, sayfa yenilenmez", async () => {
    updateProfileVisibility.mockResolvedValue({ data: [], error: null });
    insertProfileVisibility.mockResolvedValue({ error: { code: "XX000" } });

    const state = await setProfileVisibilityAction({}, fd("false"));

    expect(state.error).toBe("Profil görünürlüğü kaydedilemedi. Birazdan tekrar dene.");
    expect(state.is_public).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
