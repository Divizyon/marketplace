import { beforeEach, describe, expect, it, vi } from "vitest";
import { read_work_products } from "./queries";

vi.mock("server-only", () => ({}));

let result: { data: unknown; error: null | { message: string } };
const eq = vi.fn();
const createSignedUrls = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      from: () => {
        const q = {
          select: () => q,
          eq: (...args: unknown[]) => (eq(...args), q),
          then: (resolve: (v: unknown) => void) => resolve(result),
        };
        return q;
      },
    }),
    storage: { from: () => ({ createSignedUrls }) },
  }),
}));

const row = (over: object) => ({
  id: "p",
  name: null,
  slug: null,
  status: "published",
  rejection_reason: null,
  updated_at: "t",
  product_members: [{ user_id: "u1" }],
  product_revisions: [],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("read_work_products (T-198)", () => {
  it("üyenin silinmemiş ürünleri; bekleyen revizyon yalnız yayındakinde sayılır, görsel imzalanmaz", async () => {
    result = {
      data: [
        row({ id: "a", product_revisions: [{ status: "pending" }] }),
        row({ id: "b" }),
        row({ id: "c", status: "archived", product_revisions: [{ status: "pending" }] }),
      ],
      error: null,
    };
    const r = await read_work_products("u1");
    if (!r.ok) throw new Error("ok bekleniyordu");
    expect(r.data.map((p) => [p.id, p.name, p.has_pending_revision])).toEqual([
      ["a", "", true],
      ["b", "", false],
      ["c", "", false],
    ]);
    expect(eq.mock.calls).toEqual([
      ["is_deleted", false],
      ["product_members.user_id", "u1"],
      ["product_revisions.status", "pending"],
    ]);
    expect(createSignedUrls).not.toHaveBeenCalled();
  });

  it("okuma hatasında fail döner", async () => {
    result = { data: null, error: { message: "boom" } };
    expect((await read_work_products("u1")).ok).toBe(false);
  });
});
