import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, requireProgramTeam } = vi.hoisted(() => ({
  createClient: vi.fn(),
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));

import { get_transfer_status } from "./monitor-queries";

function query(result: unknown) {
  const q = {
    eq: vi.fn(() => q),
    gte: vi.fn(() => q),
    order: vi.fn(() => q),
    limit: vi.fn(() => Promise.resolve(result)),
  };
  return q;
}

const select = vi.fn();
const schema = vi.fn(() => ({ from: () => ({ select }) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema });
});

describe("get_transfer_status", () => {
  it("AC-5.1.4-03: Program Ekibi yetkisinden sonra son başarıyı ve hataları seçilen kolonlarla okur", async () => {
    select
      .mockReturnValueOnce(query({ data: [{ created_at: "2026-12-11T07:30:00Z" }], error: null }))
      .mockReturnValueOnce(query({ data: [], error: null }));
    await expect(get_transfer_status()).resolves.toEqual({
      ok: true,
      data: { last_success_at: "2026-12-11T07:30:00Z", errors: [] },
    });
    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(select).toHaveBeenCalledWith("created_at");
    expect(select).toHaveBeenCalledWith("created_at, endpoint, status");
  });

  it("AC-5.1.4-03: Program Ekibi değilse veri okunmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("forbidden"));
    await expect(get_transfer_status()).rejects.toThrow("forbidden");
    expect(createClient).not.toHaveBeenCalled();
  });

  it("AC-5.1.4-03: okuma hatası kullanıcıya teknik metin göstermez", async () => {
    select
      .mockReturnValueOnce(query({ data: null, error: { message: "relation missing" } }))
      .mockReturnValueOnce(query({ data: [], error: null }));
    await expect(get_transfer_status()).resolves.toEqual({
      ok: false,
      error: "Aktarım durumu yüklenemedi.",
    });
  });
});
