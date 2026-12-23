import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const requireProgramTeam = vi.fn();
const revalidatePath = vi.fn();
const updateTag = vi.fn();
const revalidateTag = vi.fn();
const listGuestMembersDb = vi.fn();
const upsertGuestMemberRpc = vi.fn();
const removeGuestMemberRpc = vi.fn();
const reorderGuestMembersRpc = vi.fn();

const checkProductE6Scope = vi.fn();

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
}));

import { SHOWCASE_TAGS } from "@/shared/cache/tags";
import {
  removeGuestMemberAction,
  reorderGuestMembersAction,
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
        },
      ],
      error: null,
    });

    const fd = new FormData();
    fd.set("full_name", "irem yılmaz");
    const state = await upsertGuestMemberAction("p-1", {}, fd);

    expect(state.success).toBe(true);
    expect(state.duplicate_warning).toContain("İrem Yılmaz");
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/[slug]", "page");
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.productById("p-1"));
  });

  it("çıkarma ve sıralama aksiyonları ilgili RPC'leri çağırır", async () => {
    removeGuestMemberRpc.mockResolvedValue({ data: true, error: null });
    reorderGuestMembersRpc.mockResolvedValue({ data: true, error: null });

    expect(await removeGuestMemberAction("p-1", "g-1")).toEqual({ success: true });
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/[slug]", "page");
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.productById("p-1"));

    updateTag.mockClear();
    revalidatePath.mockClear();

    expect(await reorderGuestMembersAction("p-1", ["g-2", "g-1"])).toEqual({ success: true });
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/[slug]", "page");
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.productById("p-1"));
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
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("RPC hatasında önbellek etiketlerini geçersiz kılmaz", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    listGuestMembersDb.mockResolvedValue({ data: [], error: null });
    upsertGuestMemberRpc.mockResolvedValue({
      data: null,
      error: { code: "55000", message: "failed", hint: null },
    });
    const fd = new FormData();
    fd.set("full_name", "Deniz Kaya");
    const upsertState = await upsertGuestMemberAction("p-1", {}, fd);
    expect(upsertState.error).toBeDefined();
    expect(updateTag).not.toHaveBeenCalled();

    removeGuestMemberRpc.mockResolvedValue({ data: false, error: null });
    expect(await removeGuestMemberAction("p-1", "g-1")).toHaveProperty("error");
    expect(updateTag).not.toHaveBeenCalled();

    reorderGuestMembersRpc.mockResolvedValue({ data: false, error: null });
    expect(await reorderGuestMembersAction("p-1", ["g-1"])).toHaveProperty("error");
    expect(updateTag).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });
});
