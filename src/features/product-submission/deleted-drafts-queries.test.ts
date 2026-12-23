import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const memberResult = vi.fn();
const productsResult = vi.fn();
const getProductActivityLogRpc = vi.fn();

vi.mock("@/shared/activity-log/rpc", () => ({
  getProductActivityLogRpc: (...args: unknown[]) => getProductActivityLogRpc(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    schema: () => ({
      from: (table: string) => {
        if (table === "product_members") {
          return {
            select: () => ({
              eq: () => memberResult(),
            }),
          };
        }
        return {
          select: () => ({
            in: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => productsResult(),
                  }),
                }),
              }),
            }),
          }),
        };
      },
    }),
  })),
}));

import { listDeletedDrafts } from "./deleted-drafts-queries";

describe("listDeletedDrafts", () => {
  beforeEach(() => {
    memberResult.mockReset();
    productsResult.mockReset();
    getProductActivityLogRpc.mockReset();
  });

  it("üyenin silinen taslaklarını ürün adı, silen kişi ve tarihle en yeni üstte döner", async () => {
    memberResult.mockResolvedValue({
      data: [{ product_id: "p-1" }, { product_id: "p-2" }],
      error: null,
    });
    productsResult.mockResolvedValue({
      data: [
        { id: "p-1", name: "Eski Taslak", updated_at: "2026-12-15T10:00:00Z" },
        { id: "p-2", name: "Yeni Taslak", updated_at: "2026-12-17T10:00:00Z" },
      ],
      error: null,
    });
    getProductActivityLogRpc
      .mockResolvedValueOnce({
        data: [
          {
            id: 12,
            revision_id: null,
            action: "deleted",
            details: null,
            created_at: "2026-12-15T10:05:00Z",
            actor_id: "u-1",
            actor_name: "Ayşe Test",
            actor_is_masked: false,
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 22,
            revision_id: null,
            action: "deleted",
            details: null,
            created_at: "2026-12-17T11:00:00Z",
            actor_id: null,
            actor_name: "Maskeli Aktör",
            actor_is_masked: true,
          },
        ],
        error: null,
      });

    const result = await listDeletedDrafts("u-1");

    expect(result).toEqual({
      ok: true,
      data: [
        {
          product_id: "p-2",
          product_name: "Yeni Taslak",
          deleted_by_name: "Maskeli Aktör",
          deleted_by_is_masked: true,
          deleted_at: "2026-12-17T11:00:00Z",
        },
        {
          product_id: "p-1",
          product_name: "Eski Taslak",
          deleted_by_name: "Ayşe Test",
          deleted_by_is_masked: false,
          deleted_at: "2026-12-15T10:05:00Z",
        },
      ],
    });
  });

  it("üyenin silinen taslağı yoksa boş liste döner ve RPC çağırmaz", async () => {
    memberResult.mockResolvedValue({ data: [{ product_id: "p-1" }], error: null });
    productsResult.mockResolvedValue({ data: [], error: null });

    const result = await listDeletedDrafts("u-1");

    expect(result).toEqual({ ok: true, data: [] });
    expect(getProductActivityLogRpc).not.toHaveBeenCalled();
  });

  it("products okuma hatasında fail döner", async () => {
    memberResult.mockResolvedValue({ data: [{ product_id: "p-1" }], error: null });
    productsResult.mockResolvedValue({ data: null, error: { message: "boom" } });

    const result = await listDeletedDrafts("u-1");

    expect(result.ok).toBe(false);
  });
});
