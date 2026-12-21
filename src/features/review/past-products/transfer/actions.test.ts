import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const requireProgramTeam = vi.fn();
const requireUser = vi.fn();
const revalidatePath = vi.fn();
const updateTag = vi.fn();
const revalidateTag = vi.fn();
const adminTransferProductOwnershipRpc = vi.fn();
const revertProductOwnershipTransferRpc = vi.fn();
const notifyPastProductTransfer = vi.fn();

const checkProductE6Scope = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  updateTag: (...a: unknown[]) => updateTag(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam: () => requireProgramTeam(),
}));
vi.mock("@/lib/auth/session", () => ({
  requireUser: () => requireUser(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({})),
}));
vi.mock("../scope", () => ({
  E6_SCOPE_REQUIRED_ERROR:
    "Bu işlem yalnızca geçmiş dönem veya pasif ekipli ürünlerde yapılabilir.",
  checkProductE6Scope: (...a: unknown[]) => checkProductE6Scope(...a),
}));
vi.mock("./notify", () => ({
  notifyPastProductTransfer: (...a: unknown[]) => notifyPastProductTransfer(...a),
}));
vi.mock("./rpc", () => ({
  adminTransferProductOwnershipRpc: (...a: unknown[]) => adminTransferProductOwnershipRpc(...a),
  revertProductOwnershipTransferRpc: (...a: unknown[]) => revertProductOwnershipTransferRpc(...a),
}));

import { SHOWCASE_TAGS } from "@/shared/cache/tags";
import { revertProductTransferAction, transferProductManagementAction } from "./actions";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const GUEST_ID = "22222222-2222-4222-8222-222222222222";
const ACTOR_ID = "99999999-9999-4999-8999-999999999999";

describe("transfer actions (T-091)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireProgramTeam.mockResolvedValue(undefined);
    requireUser.mockResolvedValue({ id: ACTOR_ID });
    notifyPastProductTransfer.mockResolvedValue(undefined);
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: true,
      is_passive_team: false,
      is_program_managed: true,
    });
  });

  it("geçerli devirde RPC çağırır, log yazar ve ilgili yolları yeniler", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    adminTransferProductOwnershipRpc.mockResolvedValue({
      data: "2026-12-13T12:00:00Z",
      error: null,
    });

    const fd = new FormData();
    fd.set("target_user_id", USER_ID);
    fd.set("matched_guest_member_id", GUEST_ID);

    const state = await transferProductManagementAction("p-1", "2026-12-13T10:00:00Z", {}, fd);

    expect(state).toEqual({ success: true });
    expect(adminTransferProductOwnershipRpc).toHaveBeenCalledWith(expect.anything(), {
      p_product_id: "p-1",
      p_target_user_id: USER_ID,
      p_matched_guest_member_id: GUEST_ID,
      p_expected_updated_at: "2026-12-13T10:00:00Z",
    });
    expect(infoSpy).toHaveBeenCalled();
    expect(notifyPastProductTransfer).toHaveBeenCalledWith({
      product_id: "p-1",
      target_user_id: USER_ID,
      actor_id: ACTOR_ID,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/products");
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/[slug]", "page");
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.productById("p-1"));
    infoSpy.mockRestore();
  });

  it("RPC hatasında mevcut yönetimin korunduğunu bildiren hata döner ve e-posta göndermez", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    adminTransferProductOwnershipRpc.mockResolvedValue({
      data: null,
      error: { code: "55000", message: "failed", hint: null },
    });

    const fd = new FormData();
    fd.set("target_user_id", USER_ID);

    const state = await transferProductManagementAction("p-1", "2026-12-13T10:00:00Z", {}, fd);
    expect(state.error).toContain("mevcut yönetim korundu");
    expect(notifyPastProductTransfer).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("stale durumda devir başarısız olur ve e-posta göndermez", async () => {
    adminTransferProductOwnershipRpc.mockResolvedValue({
      data: null,
      error: null,
    });

    const fd = new FormData();
    fd.set("target_user_id", USER_ID);

    const state = await transferProductManagementAction("p-1", "2026-12-13T10:00:00Z", {}, fd);
    expect(state.error).toContain("başka bir işlemle değişmiş");
    expect(notifyPastProductTransfer).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("devri geri alma aksiyonu revert_product_ownership_transfer RPC çağırır", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    revertProductOwnershipTransferRpc.mockResolvedValue({
      data: "2026-12-13T12:05:00Z",
      error: null,
    });

    const res = await revertProductTransferAction("p-1", "2026-12-13T12:00:00Z");
    expect(res).toEqual({ success: true });
    expect(revertProductOwnershipTransferRpc).toHaveBeenCalledWith(expect.anything(), {
      p_product_id: "p-1",
      p_expected_updated_at: "2026-12-13T12:00:00Z",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/showcase/[slug]", "page");
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.products);
    expect(updateTag).toHaveBeenCalledWith(SHOWCASE_TAGS.productById("p-1"));
    infoSpy.mockRestore();
  });

  it("devri geri alma hatasında ve stale durumda önbellek etiketlerini geçersiz kılmaz", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    revertProductOwnershipTransferRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "55000", message: "failed", hint: null },
    });
    expect(await revertProductTransferAction("p-1", "2026-12-13T12:00:00Z")).toHaveProperty(
      "error",
    );
    expect(updateTag).not.toHaveBeenCalled();

    revertProductOwnershipTransferRpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await revertProductTransferAction("p-1", "2026-12-13T12:00:00Z")).toHaveProperty(
      "error",
    );
    expect(updateTag).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("normal aktif ekip ürününde devir ve geri almayı reddeder", async () => {
    checkProductE6Scope.mockResolvedValue({
      ok: true,
      status: "published",
      is_past_period: false,
      is_passive_team: false,
      is_program_managed: false,
    });

    const fd = new FormData();
    fd.set("target_user_id", USER_ID);
    const tr = await transferProductManagementAction("p-norm", "2026-12-13T10:00:00Z", {}, fd);
    expect(tr.error).toContain("geçmiş dönem veya pasif ekipli");
    expect(adminTransferProductOwnershipRpc).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();

    const rev = await revertProductTransferAction("p-norm", "2026-12-13T10:00:00Z");
    expect(rev.error).toContain("geçmiş dönem veya pasif ekipli");
    expect(revertProductOwnershipTransferRpc).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });
});
