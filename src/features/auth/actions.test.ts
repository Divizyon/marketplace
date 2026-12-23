import { beforeEach, describe, expect, it, vi } from "vitest";
import { signIn } from "./actions";

const { canViewProgramPanel, signInWithPassword } = vi.hoisted(() => ({
  canViewProgramPanel: vi.fn(),
  signInWithPassword: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ set: vi.fn() }) }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword } }),
}));

function form(next: string) {
  const data = new FormData();
  data.set("email", "seed@example.com");
  data.set("password", "seed");
  data.set("next", next);
  return data;
}

describe("signIn yönlendirmesi", () => {
  beforeEach(() => signInWithPassword.mockResolvedValue({ error: null }));

  it.each([
    [true, "", "/review"],
    [false, "", "/products"],
    [true, "/showcase/urun", "/showcase/urun"],
    [true, "/products", "/products"],
  ])("Program Ekibi: %s, next: '%s' → %s", async (program_team, next, target) => {
    canViewProgramPanel.mockResolvedValue(program_team);
    await expect(signIn({}, form(next))).rejects.toThrow(new Error(`redirect:${target}`));
  });

  it("giriş başarısızsa yönlendirmez", async () => {
    signInWithPassword.mockResolvedValue({ error: { message: "x" } });
    expect(await signIn({}, form(""))).toEqual({ error: "E-posta veya şifre hatalı." });
  });
});
