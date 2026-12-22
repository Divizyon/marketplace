import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Row = { name: string | null; surname: string | null; avatar_url: string | null };
type Response = { data: Row | null; error: unknown };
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

const signAvatarKeys = vi.fn();
vi.mock("@/shared/participant-profile/avatar-urls", () => ({
  signAvatarKeys: (...args: unknown[]) => signAvatarKeys(...args),
}));

const { getAccount } = await import("./queries");

beforeEach(() => {
  vi.clearAllMocks();
  signAvatarKeys.mockResolvedValue(new Map());
});

describe("getAccount", () => {
  it("ortak.users'tan Ad Soyad döner", async () => {
    response = { data: { name: "Ayşe", surname: "Kaya", avatar_url: null }, error: null };
    await expect(getAccount("u1")).resolves.toEqual({ name: "Ayşe Kaya", photo_url: null });
    expect(from).toHaveBeenCalledWith("ortak.users");
  });

  it("fotoğrafı imzalı adresle döner; imza alınamazsa null (T-197)", async () => {
    response = { data: { name: "Ayşe", surname: "Kaya", avatar_url: "u4/a.jpg" }, error: null };
    signAvatarKeys.mockResolvedValueOnce(new Map([["u4/a.jpg", "https://example.invalid/a"]]));
    await expect(getAccount("u4")).resolves.toMatchObject({
      photo_url: "https://example.invalid/a",
    });
    expect(signAvatarKeys).toHaveBeenCalledWith(expect.anything(), ["u4/a.jpg"]);
    signAvatarKeys.mockResolvedValueOnce(new Map([["u4/a.jpg", null]]));
    await expect(getAccount("u5")).resolves.toEqual({ name: "Ayşe Kaya", photo_url: null });
  });

  it("okunamazsa ya da ad boşsa null", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    response = { data: null, error: { code: "42501", message: "permission denied" } };
    await expect(getAccount("u2")).resolves.toEqual({ name: null, photo_url: null });
    response = { data: { name: " ", surname: null, avatar_url: null }, error: null };
    await expect(getAccount("u3")).resolves.toEqual({ name: null, photo_url: null });
  });
});
