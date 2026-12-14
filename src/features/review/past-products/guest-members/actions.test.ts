import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const requireProgramTeam = vi.fn();
const revalidatePath = vi.fn();
const listGuestMembersDb = vi.fn();
const upsertGuestMemberRpc = vi.fn();
const removeGuestMemberRpc = vi.fn();
const reorderGuestMembersRpc = vi.fn();
const setGuestMemberVisibilityRpc = vi.fn();

const checkProductE6Scope = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam: () => requireProgramTeam(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({})),
}));
vi.mock("../scope", () => ({
  E6_SCOPE_REQUIRED_ERROR:
    "Bu işlem yalnızca geçmiş dönem veya pasif ekipli ürünlerde yapılabilir.",
  checkProductE6Scope: (...a: unknown[]) => checkProductE6Scope(...a),
}));
vi.mock("./rpc", () => ({
  listGuestMembersDb: (...a: unknown[]) => listGuestMembersDb(...a),
  upsertGuestMemberRpc: (...a: unknown[]) => upsertGuestMemberRpc(...a),
  removeGuestMemberRpc: (...a: unknown[]) => removeGuestMemberRpc(...a),
  reorderGuestMembersRpc: (...a: unknown[]) => reorderGuestMembersRpc(...a),
  setGuestMemberVisibilityRpc: (...a: unknown[]) => setGuestMemberVisibilityRpc(...a),
}));

import {
  removeGuestMemberAction,
  reorderGuestMembersAction,
  setGuestMemberVisibilityAction,
  upsertGuestMemberAction,
} from "./actions";

describe("guest-members actions (T-090)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireProgramTeam.mockResolvedValue(undefined);
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "draft",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
  });

  it("aynı Türkçe adla hesapsız üye varsa kaydı engellemeden duplicate_warning döner", async () => {
    listGuestMembersDb.mockResolvedValue({
      data: [{ id: "g-1", full_name: "İrem Yılmaz" }],
      error: null,
    });
    upsertGuestMemberRpc.mockResolvedValue({
      data: [
        {
          id: "g-2",
          full_name: "irem yılmaz",
          project_role: null,
          position: 1,
          show_name_in_showcase: false,
        },
      ],
      error: null,
    });

    const fd = new FormData();
    fd.set("full_name", "irem yılmaz");
    const state = await upsertGuestMemberAction("p-1", {}, fd);

    expect(state.success).toBe(true);
    expect(state.duplicate_warning).toContain("İrem Yılmaz");
  });

  it("çıkarma, sıralama ve görünürlük izni aksiyonları ilgili RPC'leri çağırır", async () => {
    removeGuestMemberRpc.mockResolvedValue({ data: true, error: null });
    reorderGuestMembersRpc.mockResolvedValue({ data: true, error: null });
    setGuestMemberVisibilityRpc.mockResolvedValue({ data: true, error: null });

    expect(await removeGuestMemberAction("p-1", "g-1")).toEqual({ success: true });
    expect(await reorderGuestMembersAction("p-1", ["g-2", "g-1"])).toEqual({ success: true });
    expect(await setGuestMemberVisibilityAction("p-1", "g-1", true)).toEqual({ success: true });
  });

  it("normal aktif ekip ürününde hesapsız üye eklemeyi reddeder", async () => {
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: false,
      is_passive_team: false,
      is_program_managed: false,
    });

    const fd = new FormData();
    fd.set("full_name", "Deniz Kaya");
    const state = await upsertGuestMemberAction("p-norm", {}, fd);

    expect(state.error).toContain("geçmiş dönem veya pasif ekipli");
    expect(upsertGuestMemberRpc).not.toHaveBeenCalled();
  });
});
