import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  count_archived_products,
  count_published_products,
  list_archived_products,
  list_published_products,
} from "./queries";

const { createClient, requireProgramTeam, get_last_published_at } = vi.hoisted(() => ({
  createClient: vi.fn(),
  requireProgramTeam: vi.fn(),
  get_last_published_at: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./republish/queries", () => ({ get_last_published_at }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
const USER_ID = "00000000-0000-4000-8000-0000000000aa";
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: USER_ID }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));

const query = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  or: vi.fn().mockReturnThis(),
  range: vi.fn(),
  order: vi.fn(),
};
// Oturumdaki kişinin ürün ekibi satırları (kendi ekibi · PO 10 Ara).
const members = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  in: vi.fn(),
};
const from = vi.fn((table: string) => (table === "product_members" ? members : query));
const schema = vi.fn(() => ({ from }));
const PRODUCT = {
  id: "00000000-0000-4000-8000-000000000024",
  name: "Örnek Ürün",
  slug: "ornek-urun",
  updated_at: "2026-12-05T10:00:00.123456+00:00",
  published_at: "2026-12-04T10:00:00+00:00",
  maturity: "beta",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  createClient.mockResolvedValue({ schema });
  query.order.mockResolvedValue({ data: [{ ...PRODUCT, product_revisions: [] }], error: null });
  get_last_published_at.mockResolvedValue({ ok: true, data: {} });
  members.in.mockResolvedValue({ data: [], error: null });
});

describe("list_published_products", () => {
  it("Program Ekibi için yalnızca yayımlanmış, silinmemiş ürünleri seçilen kolonlarla okur", async () => {
    await expect(list_published_products()).resolves.toEqual({
      ok: true,
      data: [
        { ...PRODUCT, is_own_team: false, has_pending_revision: false, last_published_at: null },
      ],
    });

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledWith("products");
    expect(query.select).toHaveBeenCalledExactlyOnceWith(
      "id, name, slug, updated_at, published_at, maturity, product_revisions(status)",
    );
    expect(query.eq).toHaveBeenCalledWith("status", "published");
    expect(query.eq).toHaveBeenCalledWith("is_deleted", false);
    expect(query.eq).toHaveBeenCalledWith("product_revisions.status", "pending");
    expect(query.order).toHaveBeenCalledWith("published_at", { ascending: false });
  });

  it("bekleyen güncellemesi olan ürünü işaretler", async () => {
    query.order.mockResolvedValue({
      data: [{ ...PRODUCT, product_revisions: [{ status: "pending" }] }],
      error: null,
    });
    await expect(list_published_products()).resolves.toEqual({
      ok: true,
      data: [
        { ...PRODUCT, is_own_team: false, has_pending_revision: true, last_published_at: null },
      ],
    });
  });

  it("yetki kontrolü düşerse DB'ye gitmez", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi yetkisi gerekiyor."));

    await expect(list_published_products()).rejects.toThrow("Program Ekibi yetkisi gerekiyor.");
    expect(createClient).not.toHaveBeenCalled();
  });

  it("sorgu hatasını boş listeden ayırır", async () => {
    query.order.mockResolvedValueOnce({ data: null, error: { message: "read error" } });
    query.order.mockResolvedValueOnce({ data: [], error: null });

    await expect(list_published_products()).resolves.toEqual({
      ok: false,
      error: "Yayındaki ürünler şu an yüklenemiyor.",
    });
    await expect(list_published_products()).resolves.toEqual({ ok: true, data: [] });
  });

  it("son yayın tarih-saatini son published kaydından ekler (T-026)", async () => {
    const LAST = "2026-12-08T12:30:00.5+00:00";
    get_last_published_at.mockResolvedValueOnce({ ok: true, data: { [PRODUCT.id]: LAST } });

    await expect(list_published_products()).resolves.toEqual({
      ok: true,
      data: [
        { ...PRODUCT, is_own_team: false, has_pending_revision: false, last_published_at: LAST },
      ],
    });
    expect(get_last_published_at).toHaveBeenCalledExactlyOnceWith([PRODUCT.id]);
  });

  it("son yayın okunamazsa liste yine döner, son yayın null olur", async () => {
    get_last_published_at.mockResolvedValueOnce({ ok: false, error: "x" });

    await expect(list_published_products()).resolves.toEqual({
      ok: true,
      data: [
        { ...PRODUCT, is_own_team: false, has_pending_revision: false, last_published_at: null },
      ],
    });
  });
});

describe("kendi ekibi (PO 10 Ara · T-002)", () => {
  it("oturumdaki kişinin product_members satırları tek sorguyla okunur, is_own_team işaretlenir", async () => {
    members.in.mockResolvedValue({ data: [{ product_id: PRODUCT.id }], error: null });
    await expect(list_published_products()).resolves.toMatchObject({
      ok: true,
      data: [{ id: PRODUCT.id, is_own_team: true }],
    });
    expect(from).toHaveBeenCalledWith("product_members");
    expect(members.select).toHaveBeenCalledWith("product_id");
    expect(members.eq).toHaveBeenCalledWith("user_id", USER_ID);
    expect(members.in).toHaveBeenCalledWith("product_id", [PRODUCT.id]);

    query.order.mockResolvedValue({ data: [PRODUCT], error: null });
    await expect(list_archived_products()).resolves.toEqual({
      ok: true,
      data: [{ ...PRODUCT, is_own_team: true }],
    });
  });

  it("üyelik okunamazsa liste yüklenmez (yanlış düğme gösterilmez)", async () => {
    members.in.mockResolvedValue({ data: null, error: { message: "rls" } });
    await expect(list_published_products()).resolves.toEqual({
      ok: false,
      error: "Yayındaki ürünler şu an yüklenemiyor.",
    });
    query.order.mockResolvedValue({ data: [PRODUCT], error: null });
    await expect(list_archived_products()).resolves.toEqual({
      ok: false,
      error: "Arşivlenmiş ürünler şu an yüklenemiyor.",
    });
  });

  it("boş listede üyelik sorgusu yapılmaz", async () => {
    query.order.mockResolvedValue({ data: [], error: null });
    await list_archived_products();
    expect(members.in).not.toHaveBeenCalled();
  });
});

describe("list_archived_products", () => {
  it("yalnızca arşivlenmiş, silinmemiş ürünleri okur", async () => {
    query.order.mockResolvedValue({ data: [PRODUCT], error: null });
    await expect(list_archived_products()).resolves.toEqual({
      ok: true,
      data: [{ ...PRODUCT, is_own_team: false }],
    });

    expect(requireProgramTeam).toHaveBeenCalledBefore(createClient);
    expect(query.eq).toHaveBeenCalledWith("status", "archived");
    expect(query.eq).toHaveBeenCalledWith("is_deleted", false);
  });

  it("sorgu hatasını boş listeden ayırır", async () => {
    query.order.mockResolvedValue({ data: null, error: { message: "read error" } });
    await expect(list_archived_products()).resolves.toEqual({
      ok: false,
      error: "Arşivlenmiş ürünler şu an yüklenemiyor.",
    });
  });
});

describe("arama (CU-z8r3fee69f)", () => {
  it("q yoksa or süzgeci eklenmez", async () => {
    await list_published_products();
    expect(query.or).not.toHaveBeenCalled();
  });

  it("yayındaki ürünlerde ad ve slug sunucuda imatch ile aranır, Türkçe harfler sınıflanır", async () => {
    await list_published_products("İstanbul");
    expect(query.or).toHaveBeenCalledExactlyOnceWith(
      'name.imatch."[iIıİ]stanbul",slug.imatch."[iIıİ]stanbul"',
    );
    expect(query.order).toHaveBeenCalledWith("published_at", { ascending: false });
  });

  it("arşivde aynı süzgeç uygulanır, sıralama korunur", async () => {
    query.order.mockResolvedValue({ data: [], error: null });
    await list_archived_products("ıstanbul");
    expect(query.or).toHaveBeenCalledExactlyOnceWith(
      'name.imatch."[iIıİ]stanbul",slug.imatch."[iIıİ]stanbul"',
    );
    expect(query.order).toHaveBeenCalledWith("updated_at", { ascending: false });
  });

  it("LIKE jokerleri ve regex karakterleri kaçırılır", async () => {
    await list_published_products("a%_.(");
    expect(query.or).toHaveBeenCalledExactlyOnceWith(
      'name.imatch."a%_\\\\.\\\\(",slug.imatch."a%_\\\\.\\\\("',
    );
  });
});

describe("sayfalama (CU-z8r3fee69f)", () => {
  it("page verilmezse range çağrılmaz", async () => {
    await list_published_products();
    expect(query.range).not.toHaveBeenCalled();
  });

  it("5'erli sayfa aralığı istenir: 1. sayfa 0-4, 3. sayfa 10-14", async () => {
    query.order.mockReturnValue(query);
    query.range.mockResolvedValue({ data: [], error: null });
    await list_published_products("", 1);
    await list_archived_products("", 3);
    expect(query.order).toHaveBeenNthCalledWith(1, "published_at", { ascending: false });
    expect(query.order).toHaveBeenNthCalledWith(2, "id");
    expect(query.order).toHaveBeenNthCalledWith(3, "updated_at", { ascending: false });
    expect(query.order).toHaveBeenNthCalledWith(4, "id");
    expect(query.range).toHaveBeenNthCalledWith(1, 0, 4);
    expect(query.range).toHaveBeenNthCalledWith(2, 10, 14);
  });

  it("sayım aramayı uygular, hata olursa null döner", async () => {
    const counted = { count: 12, error: null };
    query.or.mockReturnValueOnce(Promise.resolve(counted));
    await expect(count_published_products("ıstanbul")).resolves.toBe(12);
    expect(query.or).toHaveBeenLastCalledWith(
      'name.imatch."[iIıİ]stanbul",slug.imatch."[iIıİ]stanbul"',
    );
    query.or.mockReturnValueOnce(Promise.resolve({ count: null, error: { message: "x" } }));
    await expect(count_archived_products("a")).resolves.toBeNull();
  });
});
