import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { fail, ok } from "@/shared/result";
import { readUnit, unitCategoryCodes } from "@/shared/units/server";
import { listPublicCoverUrls, listShowcaseCategories, searchPublicProfiles } from "./queries";
import { search_header_results } from "./search-actions";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/shared/units/server", () => ({
  readUnit: vi.fn(),
  unitCategoryCodes: vi.fn(),
}));
vi.mock("./queries", () => ({
  listPublicCoverUrls: vi.fn(),
  withLogoIcons: vi.fn(async (covers: ReadonlyMap<string, string | null>) => new Map(covers)),
  listShowcaseCategories: vi.fn(),
  searchPublicProfiles: vi.fn(),
}));

const rpc = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(createClient).mockResolvedValue({
    schema: () => ({ rpc }),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
  vi.mocked(readUnit).mockResolvedValue(null);
  vi.mocked(unitCategoryCodes).mockResolvedValue(null);
  vi.mocked(listShowcaseCategories).mockResolvedValue(ok([{ value: "web", label: "Web" }]));
  vi.mocked(listPublicCoverUrls).mockResolvedValue(
    ok(new Map([["p1", "https://imzali/kapak.webp"]])),
  );
  vi.mocked(searchPublicProfiles).mockResolvedValue(
    ok([
      {
        user_id: "u1",
        name: "Ayşe Yılmaz",
        headline: "Ürün Tasarımcısı",
        photo_url: "https://imzali/avatar.webp",
        profile_href: "/participants/u1",
      },
    ]),
  );
  rpc.mockResolvedValue({
    data: [{ id: "p1", slug: "harita", name: "Harita", category: "web" }],
    error: null,
  });
});

describe("search_header_results", () => {
  it("boş sorguda veritabanına gitmeden boş sonuç döner", async () => {
    const res = await search_header_results("   ");
    expect(res).toEqual(
      ok({
        query: "",
        products: [],
        hasMoreProducts: false,
        people: [],
        hasMorePeople: false,
      }),
    );
    expect(rpc).not.toHaveBeenCalled();
    expect(searchPublicProfiles).not.toHaveBeenCalled();
  });

  it("ürünleri ve kişileri ayrı gruplar halinde döner, birim filtresini ürünlere uygular", async () => {
    vi.mocked(readUnit).mockResolvedValue("yazilim");
    vi.mocked(unitCategoryCodes).mockResolvedValue(["web", "mobile"]);

    const res = await search_header_results("  Ayşe  ");
    expect(rpc).toHaveBeenCalledWith(
      "list_public_products",
      expect.objectContaining({ p_query: "Ayşe", p_categories: ["web", "mobile"], p_limit: 6 }),
    );
    expect(searchPublicProfiles).toHaveBeenCalledWith("Ayşe", 6);
    expect(res).toEqual(
      ok({
        query: "Ayşe",
        products: [
          {
            id: "p1",
            slug: "harita",
            name: "Harita",
            category_label: "Web",
            cover_url: "https://imzali/kapak.webp",
          },
        ],
        hasMoreProducts: false,
        people: [
          {
            user_id: "u1",
            name: "Ayşe Yılmaz",
            headline: "Ürün Tasarımcısı",
            photo_url: "https://imzali/avatar.webp",
            profile_href: "/participants/u1",
          },
        ],
        hasMorePeople: false,
      }),
    );
  });

  it("gruplardan biri hata verirse diğer grubu yine döndürür", async () => {
    vi.mocked(searchPublicProfiles).mockResolvedValueOnce(fail("Kişiler şu an yüklenemiyor."));
    const res = await search_header_results("harita");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.products).toHaveLength(1);
      expect(res.data.people).toEqual([]);
    }
  });

  it("iki grup da hata verirse hata döner", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    vi.mocked(searchPublicProfiles).mockResolvedValueOnce(fail("Kişiler şu an yüklenemiyor."));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await search_header_results("harita");
    consoleSpy.mockRestore();
    expect(res).toEqual(fail("Arama şu an yapılamıyor."));
  });
});
