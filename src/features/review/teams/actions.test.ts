import { beforeEach, describe, expect, it, vi } from "vitest";

const requireProgramTeam = vi.fn();
const revalidatePath = vi.fn();
const updateTag = vi.fn();
const revalidateTag = vi.fn();
const createTeamRpc = vi.fn();
const updateTeamRpc = vi.fn();
const deleteTeamRpc = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  updateTag: (...a: unknown[]) => updateTag(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam: () => requireProgramTeam(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({})),
}));
vi.mock("./rpc", () => ({
  createTeamRpc: (...a: unknown[]) => createTeamRpc(...a),
  updateTeamRpc: (...a: unknown[]) => updateTeamRpc(...a),
  deleteTeamRpc: (...a: unknown[]) => deleteTeamRpc(...a),
}));

import { SHOWCASE_TAGS } from "@/shared/cache/tags";
import { createTeamAction, deleteTeamAction, updateTeamAction } from "./actions";

const PERIOD_A = "11111111-1111-4111-8111-111111111111";

function formData(name: string, is_active = "false", period_ids: string[] = []): FormData {
  const fd = new FormData();
  fd.set("name", name);
  fd.set("is_active", is_active);
  for (const pid of period_ids) fd.append("period_ids", pid);
  return fd;
}

describe("teams actions (T-089)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireProgramTeam.mockResolvedValue(undefined);
  });

  it("aynı Türkçe adla ekip varsa mevcut ekibi existing_team ile döner", async () => {
    createTeamRpc.mockResolvedValue({
      data: [{ id: "t-1", name: "QA Geçmiş Ekip", is_active: false, already_exists: true }],
      error: null,
    });

    const state = await createTeamAction({}, formData("qa gecmis ekip", "false", [PERIOD_A]));
    expect(state.existing_team).toEqual({
      id: "t-1",
      name: "QA Geçmiş Ekip",
      is_active: false,
    });
    expect(state.success).toBeUndefined();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("yeni ekip oluşturulunca /review/teams ve /review/missing-info yenilenir", async () => {
    createTeamRpc.mockResolvedValue({
      data: [{ id: "t-2", name: "Yeni Ekip", is_active: true, already_exists: false }],
      error: null,
    });

    const state = await createTeamAction({}, formData("Yeni Ekip", "true", [PERIOD_A]));
    expect(state).toEqual({ success: true });
    expect(revalidatePath).toHaveBeenCalledWith("/review/teams");
    expect(revalidatePath).toHaveBeenCalledWith("/review/missing-info");
  });

  it("düzenlemede başka ekiple ad çakışması varsa existing_team döner", async () => {
    updateTeamRpc.mockResolvedValue({
      data: [
        {
          id: null,
          name: null,
          is_active: null,
          conflict_team_id: "t-1",
          conflict_team_name: "İzmir Takımı",
        },
      ],
      error: null,
    });

    const state = await updateTeamAction("t-2", {}, formData("izmir takımı", "true"));
    expect(state.existing_team).toEqual({ id: "t-1", name: "İzmir Takımı" });
    expect(state.success).toBeUndefined();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("ekip güncellenince vitrin ürün önbelleğini geçersiz kılar", async () => {
    updateTeamRpc.mockResolvedValue({
      data: [
        {
          id: "t-2",
          name: "Yeni Ekip Adı",
          is_active: true,
          conflict_team_id: null,
          conflict_team_name: null,
        },
      ],
      error: null,
    });

    const state = await updateTeamAction("t-2", {}, formData("Yeni Ekip Adı", "true"));
    expect(state).toEqual({ success: true });
    expect(revalidatePath).toHaveBeenCalledWith("/review/teams");
    expect(revalidatePath).toHaveBeenCalledWith("/review/missing-info");
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
  });

  it("ekip güncelleme hatasında vitrin ürün önbelleğini geçersiz kılmaz", async () => {
    updateTeamRpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "forbidden", hint: "" },
    });

    const state = await updateTeamAction("t-2", {}, formData("Yeni Ekip Adı", "true"));
    expect(state.error).toBeTruthy();
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("ürüne bağlı ekip silinmek istenince 23503 hatasını Türkçe mesajla döner", async () => {
    deleteTeamRpc.mockResolvedValue({
      data: null,
      error: { code: "23503", message: "ürüne bağlı ekip silinemez", hint: "team_has_products" },
    });

    const state = await deleteTeamAction("t-1");
    expect(state.error).toContain("ekibe bağlı ürün");
  });
});
