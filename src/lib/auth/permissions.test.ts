import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireProductMember } from "./permissions";

vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
vi.mock("./session", () => ({ requireUser: () => requireUser() }));

const rpc = vi.fn();
const schema = vi.fn(() => ({ rpc }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  requireUser.mockResolvedValue({ id: "user-1" });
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
