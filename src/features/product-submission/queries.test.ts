import { beforeEach, describe, expect, it, vi } from "vitest";
import { getIsOwner, getProductTechnologies, hasLiveEligibleLink } from "./queries";

vi.mock("server-only", () => ({}));

// Zincirlenebilir sorgu taklidi: her adım kendini döner, `limit` sonucu çözer.
const limit = vi.fn();
type Query = {
  select: (columns: string) => Query;
  eq: (column: string, value: unknown) => Query;
  in: (column: string, values: readonly unknown[]) => Query;
};
const query = {
  select: vi.fn<Query["select"]>().mockReturnThis(),
  eq: vi.fn<Query["eq"]>().mockReturnThis(),
  in: vi.fn<Query["in"]>().mockReturnThis(),
  limit,
};
const from = vi.fn(() => query);
const schema = vi.fn(() => ({ from }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("hasLiveEligibleLink", () => {
  it("product_links'te ürün ve canlı bağlantı türleriyle süzer, yalnızca product_id okur", async () => {
    limit.mockResolvedValue({ data: [], error: null });
    await hasLiveEligibleLink(PRODUCT_ID);

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledWith("product_links");
    expect(query.select).toHaveBeenCalledExactlyOnceWith("product_id");
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("product_id", PRODUCT_ID);
    expect(query.in).toHaveBeenCalledExactlyOnceWith("link_type", [
      "live_demo",
      "app_store",
      "play_store",
    ]);
    expect(limit).toHaveBeenCalledWith(1);
  });

  it("check_status'a bakmaz", async () => {
    limit.mockResolvedValue({ data: [], error: null });
    await hasLiveEligibleLink(PRODUCT_ID);

    const filterCalls = [...query.eq.mock.calls, ...query.in.mock.calls];
    expect(filterCalls.some(([column]) => column === "check_status")).toBe(false);
    expect(query.select.mock.calls.flat().join()).not.toContain("check_status");
  });

  it("satır varsa true, yoksa false döner", async () => {
    limit.mockResolvedValueOnce({ data: [{ product_id: PRODUCT_ID }], error: null });
    await expect(hasLiveEligibleLink(PRODUCT_ID)).resolves.toEqual({ ok: true, data: true });

    limit.mockResolvedValueOnce({ data: [], error: null });
    await expect(hasLiveEligibleLink(PRODUCT_ID)).resolves.toEqual({ ok: true, data: false });
  });

  it("okuma hatasında fail döner", async () => {
    limit.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
    await expect(hasLiveEligibleLink(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });
});

describe("getProductTechnologies", () => {
  it("product_technologies'ten yalnızca technology_code okur ve kodları döner", async () => {
    query.eq.mockResolvedValueOnce({
      data: [{ technology_code: "t1" }, { technology_code: "t2" }],
      error: null,
    } as unknown as Query); // zincirin sonu: await sonucu çözer
    const result = await getProductTechnologies(PRODUCT_ID);

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledWith("product_technologies");
    expect(query.select).toHaveBeenCalledExactlyOnceWith("technology_code");
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("product_id", PRODUCT_ID);
    expect(result).toEqual({ ok: true, data: ["t1", "t2"] });
  });

  it("okuma hatasında fail döner, iç hata metnini kullanıcıya vermez", async () => {
    query.eq.mockResolvedValueOnce({
      data: null,
      error: { message: "iç hata" },
    } as unknown as Query);
    const result = await getProductTechnologies(PRODUCT_ID);

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("iç hata");
  });
});

describe("getIsOwner", () => {
  const USER_ID = "00000000-0000-4000-8000-0000000000a1";

  it("product_members'ta ürün ve kullanıcıyla süzer, yalnızca is_owner okur", async () => {
    limit.mockResolvedValue({ data: [{ is_owner: true }], error: null });
    const result = await getIsOwner(PRODUCT_ID, USER_ID);

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledWith("product_members");
    expect(query.select).toHaveBeenCalledExactlyOnceWith("is_owner");
    expect(query.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(query.eq).toHaveBeenCalledWith("user_id", USER_ID);
    expect(result).toEqual({ ok: true, data: true });
  });

  it("sahip değilse ya da satır yoksa false döner", async () => {
    limit.mockResolvedValueOnce({ data: [{ is_owner: false }], error: null });
    expect(await getIsOwner(PRODUCT_ID, USER_ID)).toEqual({ ok: true, data: false });
    limit.mockResolvedValueOnce({ data: [], error: null });
    expect(await getIsOwner(PRODUCT_ID, USER_ID)).toEqual({ ok: true, data: false });
  });

  it("okuma hatasında fail döner, iç hata metnini kullanıcıya vermez", async () => {
    limit.mockResolvedValue({ data: null, error: { message: "iç hata" } });
    const result = await getIsOwner(PRODUCT_ID, USER_ID);

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("iç hata");
  });
});
