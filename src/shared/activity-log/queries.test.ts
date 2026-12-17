import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getProductActivityLogRpc = vi.fn();
const guestRows = vi.fn();

vi.mock("./rpc", () => ({
  getProductActivityLogRpc: (...args: unknown[]) => getProductActivityLogRpc(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    schema: () => ({
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            in: async () => (table === "product_guest_members" ? guestRows() : { data: [] }),
          }),
          in: async () => ({ data: [] }),
        }),
      }),
    }),
  })),
}));

import {
  ACTIVITY_LOG_FORBIDDEN_ERROR,
  loadProductActivityLogPage,
} from "./queries";

describe("loadProductActivityLogPage", () => {
  beforeEach(() => {
    getProductActivityLogRpc.mockReset();
    guestRows.mockReset();
    guestRows.mockResolvedValue({ data: [] });
  });

  it("limit + 1 çekerek has_more ve next_before_id hesaplar", async () => {
    getProductActivityLogRpc.mockResolvedValue({
      data: [
        {
          id: 30,
          revision_id: null,
          action: "published",
          details: null,
          created_at: "2026-12-17T12:00:00Z",
          actor_id: "u-2",
          actor_name: "Pelin Program",
          actor_is_masked: false,
        },
        {
          id: 29,
          revision_id: null,
          action: "submitted",
          details: null,
          created_at: "2026-12-17T11:00:00Z",
          actor_id: "u-1",
          actor_name: "Ayşe Test",
          actor_is_masked: false,
        },
        {
          id: 28,
          revision_id: null,
          action: "created",
          details: null,
          created_at: "2026-12-17T10:00:00Z",
          actor_id: "u-1",
          actor_name: "Ayşe Test",
          actor_is_masked: false,
        },
      ],
      error: null,
    });

    const result = await loadProductActivityLogPage("p-1", { limit: 2 });

    expect(getProductActivityLogRpc).toHaveBeenCalledWith(expect.anything(), {
      p_product_id: "p-1",
      p_limit: 3,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.entries.map((e) => e.id)).toEqual([30, 29]);
    expect(result.data.has_more).toBe(true);
    expect(result.data.next_before_id).toBe(29);
  });

  it("guest_member_visibility_changed satırında product_guest_members üzerinden üye adını çözer", async () => {
    const guestId = "11111111-1111-4111-8111-111111111111";
    getProductActivityLogRpc.mockResolvedValue({
      data: [
        {
          id: 50,
          revision_id: null,
          action: "guest_member_visibility_changed",
          details: { guest_id: guestId, from: false, to: true },
          created_at: "2026-12-17T12:00:00Z",
          actor_id: null,
          actor_name: "Maskeli Aktör",
          actor_is_masked: true,
        },
      ],
      error: null,
    });
    guestRows.mockResolvedValue({
      data: [{ id: guestId, full_name: "Deniz Kaya" }],
    });

    const result = await loadProductActivityLogPage("p-1", { limit: 20 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.entries[0]?.notes).toEqual(["Üye: Deniz Kaya"]);
    expect(result.data.entries[0]?.actor_name).toBe("Maskeli Aktör");
    expect(result.data.entries[0]?.actor_is_masked).toBe(true);
  });

  it("42501 yetki hatasında erişim mesajı döner", async () => {
    getProductActivityLogRpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "ürün işlem geçmişine erişim yok" },
    });

    const result = await loadProductActivityLogPage("p-1");

    expect(result).toEqual({ ok: false, error: ACTIVITY_LOG_FORBIDDEN_ERROR });
  });
});
