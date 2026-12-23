import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// Sentetik veri (repo public, gerçek kişi ya da ekip verisi kullanılmaz).
const TEAM = "00000000-0000-4000-8000-000000000001";
const PERIOD = "10000000-0000-4000-8000-000000000001";

type Result = { data: unknown; error: { code?: string; message: string } | null };
type Call = { table: string; steps: unknown[][] };

let calls: Call[] = [];
let results: Record<string, Result> = {};
const createSignedUrls = vi.fn();
const createSignedUrl = vi.fn();
const storage_from = vi.fn<(bucket: string) => object>(() => ({
  createSignedUrls,
  createSignedUrl,
}));

function make_builder(table: string) {
  const call: Call = { table, steps: [] };
  calls.push(call);
  const builder: Record<string, unknown> = {
    then: (resolve: (value: Result) => unknown) =>
      Promise.resolve(results[table] ?? { data: [], error: null }).then(resolve),
  };
  for (const step of ["select", "eq", "in", "order", "range", "limit", "maybeSingle"]) {
    builder[step] = (...args: unknown[]) => {
      call.steps.push([step, ...args]);
      return builder;
    };
  }
  return builder;
}

const mockClient = {
  schema: () => ({ from: make_builder }),
  storage: { from: storage_from },
};
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => mockClient,
  createPublicClient: () => mockClient,
}));

const {
  get_public_team,
  get_team_summary,
  list_team_members,
  list_team_periods,
  list_team_products,
  sign_team_images,
} = await import("./queries");

const { getPublicProductTeam } = await import("../queries");

const steps = (table: string) => calls.find((call) => call.table === table)?.steps ?? [];

beforeEach(() => {
  calls = [];
  results = {};
  createSignedUrls.mockReset();
  createSignedUrl.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("get_public_team", () => {
  it("görünümde olmayan ekipte null döner (AC-7.3.1-04)", async () => {
    results.public_teams = { data: null, error: null };
    await expect(get_public_team("urunsuz-ekip")).resolves.toEqual({ ok: true, data: null });
  });

  it("okuma hatası 'ekip yok' gibi görünmez", async () => {
    results.public_teams = { data: null, error: { message: "bağlantı yok" } };
    const result = await get_public_team("hatali-ekip");
    expect(result.ok).toBe(false);
  });
});

describe("sign_team_images", () => {
  it("ekip bucket'ından imzalar; imzalanamayan görsel null olur", async () => {
    createSignedUrl.mockImplementation(async (key: string) =>
      key === "a/logo.png"
        ? { data: { signedUrl: "https://ornek.test/logo" }, error: null }
        : { data: null, error: { message: "bulunamadı" } },
    );
    await expect(
      sign_team_images({ logo_path: "a/logo.png", cover_path: "a/kapak.png" }),
    ).resolves.toEqual({ logo_url: "https://ornek.test/logo", cover_url: null });
    expect(storage_from).toHaveBeenCalledWith("marketplace-team-images");
  });

  it("görsel yoksa Storage'a gidilmez", async () => {
    await sign_team_images({ logo_path: null, cover_path: null });
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});

describe("list_team_members (AC-7.3.1-03)", () => {
  it("açık profili bağlantıyla, adı görünen hesapsız üyeyi adla, kalanını sayıyla döndürür", async () => {
    const empty = {
      profile_user_id: null,
      name: null,
      surname: null,
      avatar_url: null,
      display_name: null,
    };
    results.public_team_members = {
      data: [
        empty,
        { ...empty, display_name: "Zeynep Örnek" },
        { ...empty, profile_user_id: "u1", name: "Çağla", surname: "Örnek", avatar_url: null },
        empty,
      ],
      error: null,
    };
    await expect(list_team_members(TEAM)).resolves.toEqual({
      ok: true,
      data: {
        members: [
          { name: "Çağla Örnek", profile_id: "u1", avatar_url: null },
          { name: "Zeynep Örnek", profile_id: null, avatar_url: null },
        ],
        hidden_count: 2,
      },
    });
    expect(createSignedUrls).not.toHaveBeenCalled();
  });

  describe("üye fotoğrafları (T-197)", () => {
    const person = (id: string, name: string, avatar_url: string | null) => ({
      profile_user_id: id,
      name,
      surname: "Örnek",
      avatar_url,
      display_name: null,
    });
    beforeEach(() => {
      results.public_team_members = {
        data: [
          person("u1", "Ada", "u1/a.jpg"),
          person("u2", "Bora", "u2/b.jpg"),
          person("u3", "Cem", null),
        ],
        error: null,
      };
    });

    it("tek seferde imzalar; fotoğrafı olmayan ya da imzalanamayan üyede null", async () => {
      createSignedUrls.mockResolvedValue({
        data: [
          { path: "u1/a.jpg", signedUrl: "https://ornek.test/u1", error: null },
          { path: "u2/b.jpg", signedUrl: "", error: "Object not found" },
        ],
        error: null,
      });
      await expect(list_team_members(TEAM)).resolves.toMatchObject({
        ok: true,
        data: {
          members: [
            { profile_id: "u1", avatar_url: "https://ornek.test/u1" },
            { profile_id: "u2", avatar_url: null },
            { profile_id: "u3", avatar_url: null },
          ],
        },
      });
      expect(storage_from).toHaveBeenCalledWith("avatars");
      expect(createSignedUrls).toHaveBeenCalledExactlyOnceWith(
        ["u1/a.jpg", "u2/b.jpg"],
        expect.any(Number),
      );
    });

    it("imzalama tümden başarısızsa liste yine gelir", async () => {
      createSignedUrls.mockResolvedValue({ data: null, error: { message: "depo yok" } });
      await expect(list_team_members(TEAM)).resolves.toMatchObject({
        ok: true,
        data: { members: [{ avatar_url: null }, { avatar_url: null }, { avatar_url: null }] },
      });
    });
  });
});

describe("get_team_summary (AC-7.3.3-02)", () => {
  it("en çok kullanılan 5 teknolojiyi ister; olgunluk sözlük sırasıyla gelir", async () => {
    results.public_team_maturity = {
      data: [{ maturity: "beta", label: "Beta", product_count: 2 }],
      error: null,
    };
    const result = await get_team_summary(TEAM);
    expect(result).toEqual({
      ok: true,
      data: { maturity: [{ code: "beta", label: "Beta", count: 2 }], technologies: [] },
    });
    expect(steps("public_team_technologies")).toContainEqual(["limit", 5]);
    expect(steps("public_team_technologies")).toContainEqual([
      "order",
      "product_count",
      { ascending: false },
    ]);
  });
});

describe("list_team_periods (AC-7.3.3-01)", () => {
  it("en yeni dönem önce ister", async () => {
    await list_team_periods(TEAM);
    expect(steps("public_team_periods")).toContainEqual([
      "order",
      "starts_on",
      { ascending: false },
    ]);
  });
});

describe("list_team_products (AC-7.3.1-02)", () => {
  const row = (n: number, status = "published") => ({
    id: `p${n}`,
    slug: `urun-${n}`,
    name: `Ürün ${n}`,
    summary: "",
    category: null,
    maturity: "beta",
    platform: null,
    platforms: [],
    published_at: null,
    updated_at: null,
    status,
    period_id: n === 1 ? PERIOD : null,
  });
  const periods = [
    { id: PERIOD, name: "2026", ends_on: "2026-12-31", product_count: 1, member_count: 1 },
  ];

  it("kartta etiketi, filtre bağlantısında özgün kategori kodunu kullanır", async () => {
    results.categories = { data: [{ code: "game", label: "Oyun" }], error: null };
    results.public_products = {
      data: [
        { ...row(1), category: "game" },
        { ...row(2), category: "unknown" },
      ],
      error: null,
    };
    const result = await list_team_products("cinar", { period: null, page: 1 }, periods);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.products).toMatchObject([
      { category: "Oyun", category_code: "game" },
      { category: "Diğer", category_code: "unknown" },
    ]);
  });

  it("yayındakiler önce, en yeni üstte sıralar; 12'lik sayfayı ister", async () => {
    await list_team_products("cinar", { period: null, page: 2 }, periods);
    const query = steps("public_products");
    expect(query).toContainEqual(["eq", "team_slug", "cinar"]);
    expect(query.filter(([step]) => step === "order").map(([, column]) => column)).toEqual([
      "status",
      "published_at",
      "id",
    ]);
    expect(query).toContainEqual(["range", 12, 24]);
    expect(query).not.toContainEqual(["eq", "period_id", PERIOD]);
  });

  it("dönem seçiliyse süzer; arşiv işaretini ve dönem adını karta verir", async () => {
    results.public_products = { data: [row(1), row(2, "archived")], error: null };
    const result = await list_team_products("cinar", { period: PERIOD, page: 1 }, periods);
    expect(steps("public_products")).toContainEqual(["eq", "period_id", PERIOD]);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.has_next_page).toBe(false);
    expect(result.data.products.map(({ archived, period }) => [archived, period?.name])).toEqual([
      [false, "2026"],
      [true, undefined],
    ]);
  });

  it("13. satır listeye girmez, yalnız sonraki sayfayı bildirir", async () => {
    results.public_products = { data: Array.from({ length: 13 }, (_, i) => row(i)), error: null };
    const result = await list_team_products("cinar", { period: null, page: 1 }, periods);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.products).toHaveLength(12);
    expect(result.data.has_next_page).toBe(true);
  });

  it("sonuçların ötesindeki sayfa boş sayfadır, hata değildir", async () => {
    results.public_products = { data: null, error: { code: "PGRST103", message: "aralık dışı" } };
    await expect(list_team_products("cinar", { period: null, page: 99 }, periods)).resolves.toEqual(
      { ok: true, data: { products: [], has_next_page: false } },
    );
  });
});

describe("getPublicProductTeam (AC-7.3.1-04)", () => {
  it("ekip adını ekip sayfasının adresiyle döndürür", async () => {
    results.public_products = {
      data: { team_name: " Çınar Ekibi ", team_slug: "cinar-ekibi" },
      error: null,
    };
    await expect(getPublicProductTeam("p1")).resolves.toEqual({
      name: "Çınar Ekibi",
      slug: "cinar-ekibi",
    });
  });

  it("okunamazsa ya da ekip yoksa null döner, detay bozulmaz", async () => {
    results.public_products = { data: null, error: { message: "kolon yok" } };
    await expect(getPublicProductTeam("p1")).resolves.toBeNull();
    results.public_products = { data: { team_name: null, team_slug: null }, error: null };
    await expect(getPublicProductTeam("p1")).resolves.toBeNull();
  });
});
