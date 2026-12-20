import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Response = { data: { name: string | null; surname: string | null } | null; error: unknown };
let response: Response;
const from = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: (schema: string) => ({
      from: (table: string) => {
        from(`${schema}.${table}`);
        const q = { select: () => q, eq: () => q, maybeSingle: async () => response };
        return q;
      },
    }),
  }),
}));

const { getAccountName } = await import("./queries");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getAccountName", () => {
  it("ortak.users'tan Ad Soyad döner", async () => {
    response = { data: { name: "Ayşe", surname: "Kaya" }, error: null };
    await expect(getAccountName("u1")).resolves.toBe("Ayşe Kaya");
    expect(from).toHaveBeenCalledWith("ortak.users");
  });

  it("okunamazsa ya da ad boşsa null", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    response = { data: null, error: { code: "42501", message: "permission denied" } };
    await expect(getAccountName("u2")).resolves.toBeNull();
    response = { data: { name: " ", surname: null }, error: null };
    await expect(getAccountName("u3")).resolves.toBeNull();
  });
});
