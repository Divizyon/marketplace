import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  canViewProgramPanel,
  isProductOwner,
  requireProductMember,
  requireProductOwner,
  requireProgramTeam,
} from "./permissions";

vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
vi.mock("./session", () => ({ requireUser: () => requireUser() }));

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
