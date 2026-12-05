import { beforeEach, describe, expect, it, vi } from "vitest";

// Oturum taklit edilir: session.ts gerçek haliyle çalışır, altındaki Supabase istemcisi ve
// next/navigation redirect'i taklittir. Supabase'e gidilmez, kullanıcı sentetiktir.
vi.mock("server-only", () => ({}));

let sessionUser: { id: string } | null;
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: sessionUser } }) },
  }),
}));

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT;${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));

const { canCreateProduct, requireProductCreator } = await import("./permissions");

const USER = { id: "00000000-0000-4000-8000-000000000001" };

beforeEach(() => {
  vi.clearAllMocks();
  sessionUser = null;
});

describe("canCreateProduct (AC-1.1.1-09)", () => {
  it("oturum varsa true", async () => {
    sessionUser = USER;
    await expect(canCreateProduct()).resolves.toBe(true);
  });

  it("oturum yoksa false; fırlatmaz, yönlendirmez", async () => {
    await expect(canCreateProduct()).resolves.toBe(false);
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("requireProductCreator (AC-1.1.1-09)", () => {
  it("oturum varsa geçer", async () => {
    sessionUser = USER;
    await expect(requireProductCreator()).resolves.toBeUndefined();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("oturum yoksa /login'e yönlendirir", async () => {
    await expect(requireProductCreator()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/login");
  });
});
