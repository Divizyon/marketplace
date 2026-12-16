import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  can_edit_team_identity,
  canViewProgramPanel,
  isProductOwner,
  isProgramTeam,
  PROGRAM_TEAM_REQUIRED,
  require_team_identity_editor,
  requireProductMember,
  requireProductOwner,
  requireProgramTeam,
  TEAM_IDENTITY_EDITOR_REQUIRED,
} from "./permissions";

vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
const getSessionUser = vi.fn();
vi.mock("./session", () => ({
  requireUser: () => requireUser(),
  getSessionUser: () => getSessionUser(),
}));

const rpc = vi.fn();
const maybeSingle = vi.fn();
const query = { select: vi.fn(), eq: vi.fn(), maybeSingle };
query.select.mockReturnValue(query);
query.eq.mockReturnValue(query);
const from = vi.fn(() => query);
const schema = vi.fn(() => ({ rpc, from }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  requireUser.mockResolvedValue({ id: "user-1" });
  getSessionUser.mockResolvedValue({ id: "user-1" });
});

describe("requireProgramTeam", () => {
  it("oturumsuzsa requireUser yönlendirir ve RPC çağrılmaz", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(requireProgramTeam()).rejects.toThrow("NEXT_REDIRECT");
    expect(schema).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("yetkisizse (false veya null) fırlatır", async () => {
    rpc.mockResolvedValueOnce({ data: false, error: null });
    await expect(requireProgramTeam()).rejects.toThrow("Program Ekibine açıktır");
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(requireProgramTeam()).rejects.toThrow("Program Ekibine açıktır");
  });

  it("yetkiliyse çözülür ve ortak.has_permission doğru argümanlarla çağrılır", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(requireProgramTeam()).resolves.toBeUndefined();
    expect(requireUser).toHaveBeenCalledOnce();
    expect(schema).toHaveBeenCalledWith("ortak");
    expect(rpc).toHaveBeenCalledWith("has_permission", {
      p_app: "marketplace",
      p_resource: "products",
      p_action: "read",
    });
  });

  it("RPC hatasında fırlatır ve erişim açılmaz", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
    await expect(requireProgramTeam()).rejects.toThrow("Yetki kontrolü yapılamadı: bağlantı yok");
  });
});

describe("isProgramTeam", () => {
  it("oturumsuzsa requireUser yönlendirir ve RPC çağrılmaz", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(isProgramTeam()).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("yetkiliyse true döner; ortak.has_permission okuma izniyle çağrılır", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(isProgramTeam()).resolves.toBe(true);
    expect(requireUser).toHaveBeenCalledOnce();
    expect(schema).toHaveBeenCalledWith("ortak");
    expect(rpc).toHaveBeenCalledWith("has_permission", {
      p_app: "marketplace",
      p_resource: "products",
      p_action: "read",
    });
  });

  it("yetkisizse (false veya null) false döner, fırlatmaz", async () => {
    rpc.mockResolvedValueOnce({ data: false, error: null });
    await expect(isProgramTeam()).resolves.toBe(false);
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(isProgramTeam()).resolves.toBe(false);
  });

  it("RPC hatasında fırlatır: DB hatası yetki reddi sayılmaz", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
    await expect(isProgramTeam()).rejects.toThrow("Yetki kontrolü yapılamadı: bağlantı yok");
  });

  it("erişim mesajı requireProgramTeam'in metniyle aynıdır", async () => {
    expect(PROGRAM_TEAM_REQUIRED).toBe("Bu sayfa yalnızca Program Ekibine açıktır.");
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(requireProgramTeam()).rejects.toThrow(PROGRAM_TEAM_REQUIRED);
  });
});

describe("canViewProgramPanel", () => {
  it("yalnız yetki doğrulandığında panel bağlantısını açar", async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null });
    await expect(canViewProgramPanel()).resolves.toBe(true);
    rpc.mockResolvedValueOnce({ data: false, error: null });
    await expect(canViewProgramPanel()).resolves.toBe(false);
    rpc.mockResolvedValueOnce({ data: null, error: { message: "bağlantı yok" } });
    await expect(canViewProgramPanel()).resolves.toBe(false);
  });
});

describe("requireProductMember", () => {
  it("üyeyse çözülür ve marketplace.is_product_member çağrılır", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(requireProductMember(PRODUCT_ID)).resolves.toBeUndefined();
    expect(requireUser).toHaveBeenCalledOnce();
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledWith("is_product_member", { p_product_id: PRODUCT_ID });
  });

  it("üye değilse fırlatır", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(requireProductMember(PRODUCT_ID)).rejects.toThrow("ekibinde değilsiniz");
  });

  it("RPC hatasında fırlatır", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
    await expect(requireProductMember(PRODUCT_ID)).rejects.toThrow(
      "Üyelik kontrolü yapılamadı: bağlantı yok",
    );
  });
});

describe("requireProductOwner", () => {
  it("Ürün Sahibiyse çözülür; kendi satırına bakar", async () => {
    maybeSingle.mockResolvedValue({ data: { is_owner: true }, error: null });
    await expect(requireProductOwner(PRODUCT_ID)).resolves.toBeUndefined();
    expect(from).toHaveBeenCalledWith("product_members");
    expect(query.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(query.eq).toHaveBeenCalledWith("user_id", "user-1");
  });

  it("üye ama sahip değilse fırlatır", async () => {
    maybeSingle.mockResolvedValue({ data: { is_owner: false }, error: null });
    await expect(requireProductOwner(PRODUCT_ID)).rejects.toThrow("yalnızca Ürün Sahibi");
  });

  it("üye değilse (satır yok) fırlatır", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(requireProductOwner(PRODUCT_ID)).rejects.toThrow("yalnızca Ürün Sahibi");
  });

  it("sorgu hatasında fırlatır", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
    await expect(requireProductOwner(PRODUCT_ID)).rejects.toThrow(
      "Sahiplik kontrolü yapılamadı: bağlantı yok",
    );
  });
});

describe("isProductOwner", () => {
  it("Ürün Sahibiyse true döner; kendi satırına bakar", async () => {
    maybeSingle.mockResolvedValue({ data: { is_owner: true }, error: null });
    await expect(isProductOwner(PRODUCT_ID)).resolves.toBe(true);
    expect(query.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(query.eq).toHaveBeenCalledWith("user_id", "user-1");
  });

  it("üye ama sahip değilse ya da satır yoksa false döner, fırlatmaz", async () => {
    maybeSingle.mockResolvedValueOnce({ data: { is_owner: false }, error: null });
    await expect(isProductOwner(PRODUCT_ID)).resolves.toBe(false);
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(isProductOwner(PRODUCT_ID)).resolves.toBe(false);
  });

  it("sorgu hatasında fırlatır", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
    await expect(isProductOwner(PRODUCT_ID)).rejects.toThrow(
      "Sahiplik kontrolü yapılamadı: bağlantı yok",
    );
  });
});

describe("can_edit_team_identity, require_team_identity_editor (AC-7.3.2-01)", () => {
  const TEAM_ID = "00000000-0000-4000-8000-000000000009";

  it("ziyaretçide false döner, veritabanına gidilmez", async () => {
    getSessionUser.mockResolvedValue(null);
    await expect(can_edit_team_identity(TEAM_ID)).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("kararı veritabanı fonksiyonundan alır", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(can_edit_team_identity(TEAM_ID)).resolves.toBe(true);
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledWith("can_edit_team_identity", { p_team_id: TEAM_ID });
    await expect(require_team_identity_editor(TEAM_ID)).resolves.toBeUndefined();
  });

  it("yetkisizse require_team_identity_editor fırlatır", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(require_team_identity_editor(TEAM_ID)).rejects.toThrow(
      TEAM_IDENTITY_EDITOR_REQUIRED,
    );
  });

  it("sorgu hatası yetki reddi gibi görünmez", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
    await expect(can_edit_team_identity(TEAM_ID)).rejects.toThrow("Yetki kontrolü yapılamadı");
  });

  it("oturumsuz kayıtta giriş ekranına yönlendirir", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(require_team_identity_editor(TEAM_ID)).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).not.toHaveBeenCalled();
  });
});
