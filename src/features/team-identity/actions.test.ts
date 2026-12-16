// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "kisi-1" }) }));

const EDITOR_REQUIRED = "Bu ekibin sayfasını düzenleme yetkiniz yok.";
const require_editor = vi.fn();
const can_decide = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  TEAM_IDENTITY_EDITOR_REQUIRED: "Bu ekibin sayfasını düzenleme yetkiniz yok.",
  require_team_identity_editor: (id: string) => require_editor(id),
  canDecideMarketplaceProducts: () => can_decide(),
}));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ schema: () => ({ rpc }) }),
}));

const { remove_team_content, save_team_identity } = await import("./actions");

const TEAM = "00000000-0000-4000-8000-000000000001";
const VERSION = "2026-12-16T09:30:00+00:00";
const NEXT = "2026-12-16T09:31:00+00:00";

function identity_form(story = "Hikâye") {
  const form_data = new FormData();
  form_data.set("expected_updated_at", VERSION);
  form_data.set("logo_path", "");
  form_data.set("cover_path", "");
  form_data.set("story", story);
  return form_data;
}
function removal_form() {
  const form_data = new FormData();
  form_data.set("fields", "logo");
  form_data.set("reason", "Uygunsuz görsel");
  return form_data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  require_editor.mockResolvedValue(undefined);
  can_decide.mockResolvedValue(true);
});

describe("save_team_identity", () => {
  it("açılan sürümle kaydeder, yeni sürümü döndürür ve ekip sayfasını yeniler (AC-7.3.2-04)", async () => {
    rpc.mockResolvedValue({ data: NEXT, error: null });
    await expect(save_team_identity(TEAM, {}, identity_form())).resolves.toEqual({
      success: true,
      updated_at: NEXT,
    });
    expect(rpc).toHaveBeenCalledWith("update_team_identity", {
      p_team_id: TEAM,
      p_expected_updated_at: VERSION,
      p_logo_path: null,
      p_cover_path: null,
      p_story: "Hikâye",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/teams/[slug]", "page");
  });

  it("eşzamanlı kayıtta ikinci kullanıcıyı bilgilendirir, başarı göstermez", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const state = await save_team_identity(TEAM, { updated_at: NEXT }, identity_form());
    expect(state.success).toBeUndefined();
    expect(state.error).toContain("Siz düzenlerken");
    expect(state.updated_at).toBe(NEXT);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("yetkisiz kişide veritabanına yazma denemesi yapılmaz (AC-7.3.2-01)", async () => {
    require_editor.mockRejectedValue(new Error(EDITOR_REQUIRED));
    const state = await save_team_identity(TEAM, {}, identity_form());
    expect(state.error).toBe(EDITOR_REQUIRED);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("yetki sorgusu bozulursa yetki reddi denmez", async () => {
    require_editor.mockRejectedValue(new Error("bağlantı yok"));
    const state = await save_team_identity(TEAM, {}, identity_form());
    expect(state.error).toContain("kaydedilemedi");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("veritabanının yetki ve geçersiz değer reddini anlaşılır gösterir", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "" } });
    expect((await save_team_identity(TEAM, {}, identity_form())).error).toBe(EDITOR_REQUIRED);
    rpc.mockResolvedValueOnce({ data: null, error: { code: "22023", message: "" } });
    expect((await save_team_identity(TEAM, {}, identity_form())).error).toContain("kabul edilmedi");
  });

  it("uzun hikâyeyi alan hatası olarak döndürür", async () => {
    const state = await save_team_identity(TEAM, {}, identity_form("a".repeat(601)));
    expect(state.fieldErrors?.story).toContain("600");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("remove_team_content (AC-7.3.2-04)", () => {
  it("Program Ekibi seçilen alanı gerekçesiyle kaldırır", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(remove_team_content(TEAM, {}, removal_form())).resolves.toEqual({ success: true });
    expect(rpc).toHaveBeenCalledWith("remove_team_identity_content", {
      p_team_id: TEAM,
      p_fields: ["logo"],
      p_reason: "Uygunsuz görsel",
    });
  });

  it("Program Ekibi değilse reddeder", async () => {
    can_decide.mockResolvedValue(false);
    const state = await remove_team_content(TEAM, {}, removal_form());
    expect(state.error).toContain("Program Ekibi");
    expect(rpc).not.toHaveBeenCalled();
  });
});
