import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TeamActionState } from "./team-types";

// Sunucu modülleri ve bağımlılıklar taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const revalidatePath = vi.fn();
const revalidateTag = vi.fn();
const updateTag = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (p: string) => revalidatePath(p),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
  updateTag: (...a: unknown[]) => updateTag(...a),
}));

const redirect = vi.fn((path: string) => {
  throw new Error(`REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({ redirect: (p: string) => redirect(p) }));

// after() görevleri toplanır; testte elle çalıştırılır.
const afterTasks: (() => unknown)[] = [];
vi.mock("next/server", () => ({ after: (task: () => unknown) => afterTasks.push(task) }));

const notify_ownership_transfer = vi.fn();
vi.mock("./transfer-notify", () => ({
  notify_ownership_transfer: (e: unknown) => notify_ownership_transfer(e),
}));

const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));

const requireProductOwner = vi.fn();
const requireProductMember = vi.fn();
const isProductOwner = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  isProductOwner: (id: string) => isProductOwner(id),
  requireProductOwner: (id: string) => requireProductOwner(id),
  requireProductMember: (id: string) => requireProductMember(id),
}));

const getProjectRoles = vi.fn();
const getActiveParticipants = vi.fn();
vi.mock("./team-queries", () => ({
  getProjectRoles: () => getProjectRoles(),
  getActiveParticipants: () => getActiveParticipants(),
}));

/** Fonksiyon adına göre RPC sonucu. Tablolara yazım beklenmez; yalnızca üye okuma (select) izinli. */
let rpcResults: Record<string, { error?: unknown; data?: boolean | null }>;
let memberRow: { is_owner: boolean } | null;
const rpc = vi.fn();
const writes = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      rpc: (name: string, args: unknown) => {
        rpc(name, args);
        return Promise.resolve({
          data: rpcResults[name]?.data ?? null,
          error: rpcResults[name]?.error ?? null,
        });
      },
      from: (table: string) => {
        const query = {
          select: () => query,
          eq: () => query,
          maybeSingle: () => Promise.resolve({ data: memberRow, error: null }),
          insert: () => writes(table),
          update: () => writes(table),
          delete: () => writes(table),
        };
        return query;
      },
    }),
  }),
}));

const {
  addTeamMember,
  changeTeamMemberRole,
  removeTeamMember,
  leaveTeam,
  transferProductOwnership,
} = await import("./team-actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const USER_A = "00000000-0000-4000-8000-00000000000a";
const USER_B = "00000000-0000-4000-8000-00000000000b";
const INITIAL: TeamActionState = {};

function form(values: Record<string, string>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => fd.set(k, v));
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  afterTasks.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpcResults = {};
  memberRow = { is_owner: false };
  requireUser.mockResolvedValue({ id: USER_A });
  requireProductOwner.mockResolvedValue(undefined);
  requireProductMember.mockResolvedValue(undefined);
  isProductOwner.mockResolvedValue(false);
  getProjectRoles.mockResolvedValue({ ok: true, data: [{ value: "role_a", label: "Rol A" }] });
  getActiveParticipants.mockResolvedValue({
    ok: true,
    data: [{ id: USER_A, fullName: "Ayşe Yılmaz" }],
  });
});

describe("addTeamMember", () => {
  const add = (values: Record<string, string>) => addTeamMember(PRODUCT_ID, INITIAL, form(values));

  it("Ürün Sahibi yetkisi lib/auth ile denetlenir, üye fonksiyonla eklenir (AC-1.3.1-01)", async () => {
    const state = await add({ user_id: USER_A, project_role: "role_a" });
    expect(requireProductOwner).toHaveBeenCalledWith(PRODUCT_ID);
    expect(rpc).toHaveBeenCalledWith("add_product_member", {
      p_product_id: PRODUCT_ID,
      p_user_id: USER_A,
      p_project_role: "role_a",
    });
    expect(writes).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}/team`);
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(state).toEqual({ success: true });
  });

  it("Ürün Sahibi olmayan üye ekleyemez: yetki kontrolü düşer, veritabanına gidilmez (AC-1.7.1-03)", async () => {
    requireProductOwner.mockRejectedValue(new Error("Ürün Sahibi değilsiniz."));
    await expect(add({ user_id: USER_A, project_role: "role_a" })).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rol seçilmezse alan hatası döner, fonksiyon çağrılmaz (AC-1.3.1-02)", async () => {
    const state = await add({ user_id: USER_A });
    expect(state.fieldErrors?.project_role).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("aktif katılımcı olmayan kişi eklenemez", async () => {
    const state = await add({ user_id: USER_B, project_role: "role_a" });
    expect(state.fieldErrors?.user_id).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ekipte olan kişi tekrar eklenemez: 23505 kişi alanına döner (AC-1.3.1-01)", async () => {
    rpcResults.add_product_member = { error: { code: "23505", message: "duplicate key" } };
    const state = await add({ user_id: USER_A, project_role: "role_a" });
    expect(state).toEqual({ fieldErrors: { user_id: "Bu kişi zaten ürün ekibinde." } });
  });

  it("diğer hatalarda iç metin gösterilmez, kullanıcı bilgilendirilir (AC-1.3.1-05)", async () => {
    rpcResults.add_product_member = { error: { code: "XX000", message: "iç hata ayrıntısı" } };
    const state = await add({ user_id: USER_A, project_role: "role_a" });
    expect(state.error).toBe("Üye şu an eklenemedi. Lütfen tekrar deneyin.");
    expect(state.error).not.toContain("iç hata");
  });

  it("geçersiz ürün kimliğinde hiçbir şey çağrılmaz", async () => {
    const state = await addTeamMember("abc", INITIAL, form({}));
    expect(state.error).toBeTruthy();
    expect(requireUser).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("changeTeamMemberRole", () => {
  it("ürün ekibindeki herkes rol güncelleyebilir (AC-1.3.1-03)", async () => {
    const state = await changeTeamMemberRole(
      PRODUCT_ID,
      INITIAL,
      form({ user_id: USER_B, project_role: "role_a" }),
    );
    // Rol tabanlı izin matrisi yok: üyelik yeterli (AC-1.7.1-02).
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(requireProductOwner).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("update_member_role", {
      p_product_id: PRODUCT_ID,
      p_user_id: USER_B,
      p_project_role: "role_a",
    });
    expect(state).toEqual({ success: true });
  });

  it("yetki hatası (42501) anlaşılır mesaja çevrilir", async () => {
    rpcResults.update_member_role = { error: { code: "42501", message: "permission denied" } };
    const state = await changeTeamMemberRole(
      PRODUCT_ID,
      INITIAL,
      form({ user_id: USER_B, project_role: "role_a" }),
    );
    expect(state.error).toBe("Bu işlem için yetkiniz yok.");
  });
});

describe("removeTeamMember", () => {
  it("Ürün Sahibi üyeyi çıkarır (AC-1.3.1-01)", async () => {
    const state = await removeTeamMember(PRODUCT_ID, INITIAL, form({ user_id: USER_B }));
    expect(requireProductOwner).toHaveBeenCalledWith(PRODUCT_ID);
    expect(rpc).toHaveBeenCalledWith("remove_product_member", {
      p_product_id: PRODUCT_ID,
      p_user_id: USER_B,
    });
    expect(state).toEqual({ success: true });
  });

  it("Ürün Sahibi olmayan üye çıkaramaz: veritabanına gidilmez (AC-1.7.1-03)", async () => {
    requireProductOwner.mockRejectedValue(new Error("Bu işlemi yalnızca Ürün Sahibi yapabilir."));
    await expect(
      removeTeamMember(PRODUCT_ID, INITIAL, form({ user_id: USER_B })),
    ).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("geçersiz üye kimliğinde fonksiyon çağrılmaz", async () => {
    const state = await removeTeamMember(PRODUCT_ID, INITIAL, form({ user_id: "abc" }));
    expect(state.error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("Ürün Sahibi satırı (kendisi dahil) çıkarılamaz; önce sahiplik devri gerekir (AC-1.7.1-04)", async () => {
    memberRow = { is_owner: true };
    const state = await removeTeamMember(PRODUCT_ID, INITIAL, form({ user_id: USER_A }));
    expect(state.error).toMatch(/sahipliği/);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("leaveTeam", () => {
  it("üye ayrılır ve Ürünlerim'e yönlendirilir (AC-1.3.1-03)", async () => {
    await expect(leaveTeam(PRODUCT_ID)).rejects.toThrow("REDIRECT:/products");
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(rpc).toHaveBeenCalledWith("leave_product", { p_product_id: PRODUCT_ID });
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
  });

  it("Ürün Sahibi sahipliği devretmeden ayrılamaz: veritabanına gidilmez (AC-1.7.1-04)", async () => {
    isProductOwner.mockResolvedValue(true);
    const state = await leaveTeam(PRODUCT_ID);
    expect(state.error).toMatch(/sahipliği/);
    expect(rpc).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("ekipte olmayan (ör. çıkarılmış) kişi işlem yapamaz (AC-1.7.1-04)", async () => {
    requireProductMember.mockRejectedValue(new Error("Bu ürünün ekibinde değilsiniz."));
    await expect(leaveTeam(PRODUCT_ID)).rejects.toThrow();
    await expect(
      changeTeamMemberRole(PRODUCT_ID, INITIAL, form({ user_id: USER_B, project_role: "role_a" })),
    ).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("veritabanı reddederse yönlendirme olmaz, mesaj döner", async () => {
    rpcResults.leave_product = { error: { code: "P0001", message: "owner cannot leave" } };
    const state = await leaveTeam(PRODUCT_ID);
    expect(state.error).toBe("Ekipten şu an ayrılamadınız. Lütfen tekrar deneyin.");
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("transferProductOwnership", () => {
  it("Ürün Sahibi ekipteki başka üyeye devreder; yalnızca devir fonksiyonu çağrılır (AC-1.7.2-01/02)", async () => {
    rpcResults.transfer_product_ownership = { data: true };
    const state = await transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_B }));
    expect(requireUser).toHaveBeenCalled();
    expect(requireProductOwner).toHaveBeenCalledWith(PRODUCT_ID);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("transfer_product_ownership", {
      p_product_id: PRODUCT_ID,
      p_new_owner_id: USER_B,
      p_expected_owner_id: USER_A,
    });
    // Ürün ve üye tablolarına doğrudan yazılmaz; durum ve bilgiler fonksiyon dışında değişmez.
    expect(writes).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}/team`);
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(state).toEqual({ success: true });
  });

  it("Ürün Sahibi olmayan (ör. devri az önce yapmış) devredemez: veritabanına gidilmez", async () => {
    requireProductOwner.mockRejectedValue(new Error("Bu işlemi yalnızca Ürün Sahibi yapabilir."));
    await expect(
      transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_B })),
    ).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("üye seçilmezse alan hatası döner, fonksiyon çağrılmaz", async () => {
    const state = await transferProductOwnership(PRODUCT_ID, INITIAL, form({}));
    expect(state.fieldErrors?.user_id).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ekipte olmayan kişiye devredilemez", async () => {
    memberRow = null;
    const state = await transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_B }));
    expect(state.fieldErrors?.user_id).toMatch(/ürün ekibinde değil/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sahibin kendisine devir yapılamaz", async () => {
    memberRow = { is_owner: true };
    const state = await transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_A }));
    expect(state.fieldErrors?.user_id).toMatch(/zaten sizde/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("devir başarısız olursa sahip korunur ve kullanıcı bilgilendirilir (AC-1.7.2-04)", async () => {
    rpcResults.transfer_product_ownership = { error: { code: "P0001", message: "iç hata" } };
    const state = await transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_B }));
    expect(state.error).toMatch(/Ürün Sahibi değişmedi/);
    expect(state.error).not.toMatch(/iç hata/);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([false, null])(
    "RPC %s döndürürse başarı göstermez ve sayfayı yenilemez",
    async (data) => {
      rpcResults.transfer_product_ownership = { data };
      const state = await transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_B }));
      expect(state.error).toBe(
        "Devir uygulanmadı. Sayfayı yenileyip güncel ekip durumunu kontrol edin.",
      );
      expect(state.success).toBeUndefined();
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it("başarılı devirden sonra yeni sahibe bildirim, yanıttan sonra gönderilir (AC-1.7.2-03)", async () => {
    rpcResults.transfer_product_ownership = { data: true };
    await transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_B }));
    // Yanıttan önce gönderilmez.
    expect(notify_ownership_transfer).not.toHaveBeenCalled();
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]();
    expect(notify_ownership_transfer).toHaveBeenCalledWith({
      product_id: PRODUCT_ID,
      new_owner_id: USER_B,
      actor_id: USER_A,
    });
  });

  it.each([
    ["false", { data: false }],
    ["hata", { error: { code: "P0001", message: "iç hata" } }],
  ])("devir uygulanmazsa (%s) bildirim kurulmaz", async (_label, outcome) => {
    rpcResults.transfer_product_ownership = outcome;
    await transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_B }));
    expect(afterTasks).toHaveLength(0);
    expect(notify_ownership_transfer).not.toHaveBeenCalled();
  });

  it("veritabanı yetki hatası (42501) anlaşılır mesaja çevrilir", async () => {
    rpcResults.transfer_product_ownership = { error: { code: "42501", message: "denied" } };
    const state = await transferProductOwnership(PRODUCT_ID, INITIAL, form({ user_id: USER_B }));
    expect(state.error).toBe("Bu işlem için yetkiniz yok.");
  });

  it("geçersiz ürün kimliğinde hiçbir şey çağrılmaz", async () => {
    const state = await transferProductOwnership("abc", INITIAL, form({ user_id: USER_B }));
    expect(state.error).toBeTruthy();
    expect(requireProductOwner).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});
