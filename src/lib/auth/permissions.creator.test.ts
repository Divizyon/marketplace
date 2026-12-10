import { beforeEach, describe, expect, it, vi } from "vitest";

// Oturum taklit edilir: session.ts gerçek haliyle çalışır, altındaki Supabase istemcisi ve
// next/navigation redirect'i taklittir. Supabase'e gidilmez, kullanıcı sentetiktir.
vi.mock("server-only", () => ({}));

let sessionUser: { id: string } | null;
let rpcResult: { data: unknown; error: { message: string } | null };
const rpc = vi.fn(async () => rpcResult);
const schema = vi.fn(() => ({ rpc }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: sessionUser } }) },
    schema,
  }),
}));

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT;${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));

const { canCreateProduct, requireProductCreator, PRODUCT_CREATOR_REQUIRED, hasPermissionHint } =
  await import("./permissions");

const USER = { id: "00000000-0000-4000-8000-000000000001" };

beforeEach(() => {
  vi.clearAllMocks();
  sessionUser = null;
  rpcResult = { data: true, error: null };
});

describe("canCreateProduct (AC-1.1.1-09 · çekirdek katılımcı)", () => {
  it("can_create_product() true ise true", async () => {
    sessionUser = USER;
    await expect(canCreateProduct()).resolves.toBe(true);
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledWith("can_create_product");
  });

  it("listede değilse (false) false", async () => {
    sessionUser = USER;
    rpcResult = { data: false, error: null };
    await expect(canCreateProduct()).resolves.toBe(false);
  });

  it("sorgu hatasında false; fırlatmaz", async () => {
    sessionUser = USER;
    rpcResult = { data: null, error: { message: "bağlantı" } };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(canCreateProduct()).resolves.toBe(false);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("oturum yoksa false; RPC çağrılmaz, yönlendirmez", async () => {
    await expect(canCreateProduct()).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("requireProductCreator (AC-1.1.1-09)", () => {
  it("listedeyse geçer", async () => {
    sessionUser = USER;
    await expect(requireProductCreator()).resolves.toBeUndefined();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("listede değilse PRODUCT_CREATOR_REQUIRED fırlatır", async () => {
    sessionUser = USER;
    rpcResult = { data: false, error: null };
    await expect(requireProductCreator()).rejects.toThrow(PRODUCT_CREATOR_REQUIRED);
  });

  it("sorgu hatasında yetki reddinden ayrı hata fırlatır", async () => {
    sessionUser = USER;
    rpcResult = { data: null, error: { message: "bağlantı" } };
    await expect(requireProductCreator()).rejects.toThrow("Yetki kontrolü yapılamadı");
  });

  it("oturum yoksa /login'e yönlendirir", async () => {
    await expect(requireProductCreator()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/login");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("hasPermissionHint", () => {
  it("42501 + hint eşleşirse true", () => {
    expect(hasPermissionHint({ code: "42501", hint: "own_team_product" }, "own_team_product")).toBe(
      true,
    );
  });

  it("hint'siz ya da farklı kodda false", () => {
    expect(hasPermissionHint({ code: "42501", hint: "" }, "own_team_product")).toBe(false);
    expect(hasPermissionHint({ code: "23514", hint: "own_team_product" }, "own_team_product")).toBe(
      false,
    );
    expect(hasPermissionHint(null, "core_participant_required")).toBe(false);
  });
});
