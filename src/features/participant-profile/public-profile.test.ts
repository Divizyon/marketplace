import { describe, expect, it } from "vitest";
import {
  buildPublicProfilePage,
  type PublicProfile,
  type PublicProfilePageInput,
  type PublicProductRow,
} from "./public-profile";

// Sentetik veri.
const PROFILE: PublicProfile = {
  user_id: "00000000-0000-4000-8000-000000000001",
  name: "Ayşe",
  surname: "Yılmaz",
  headline: "Ön yüz geliştirici",
  bio: null,
  show_periods: true,
  show_badges: true,
  show_collaborators: true,
  show_timeline: true,
  accepts_contact_requests: false,
};

function product(id: string, overrides: Partial<PublicProductRow> = {}): PublicProductRow {
  return {
    id,
    slug: `urun-${id}`,
    name: `Ürün ${id}`,
    summary: "Özet",
    category: "egitim",
    maturity: "beta",
    platform: null,
    platforms: ["web"],
    period_id: "p1",
    published_at: "2026-10-01T00:00:00Z",
    ...overrides,
  };
}

function input(overrides: Partial<PublicProfilePageInput> = {}): PublicProfilePageInput {
  return {
    profile: PROFILE,
    memberships: [
      { product_id: "a", status: "published", role_label: "Frontend", featured_position: null },
      { product_id: "b", status: "published", role_label: "Backend", featured_position: 2 },
      { product_id: "c", status: "archived", role_label: "Frontend", featured_position: 1 },
      { product_id: "d", status: "published", role_label: null, featured_position: 1 },
    ],
    products: [
      product("a", { published_at: "2026-11-01T00:00:00Z" }),
      product("b"),
      product("c", { period_id: "p2" }),
      product("d", { name: "Çizim", published_at: "2026-09-01T00:00:00Z" }),
    ],
    category_labels: new Map([["egitim", "Eğitim"]]),
    platform_options: [
      { code: "web", label: "Web" },
      { code: "mobile", label: "Mobil" },
    ],
    periods: [
      { id: "p2", name: "2026 Güz", starts_on: "2026-09-01", ends_on: "2026-12-31" },
      { id: "p1", name: "2026 Bahar", starts_on: "2026-02-01", ends_on: "2026-06-30" },
      { id: "p3", name: "2025", starts_on: "2025-01-01", ends_on: "2025-12-31" },
    ],
    covers: new Map([["a", "https://example.invalid/a.webp"]]),
    timeline_rows: [],
    ...overrides,
  };
}

describe("buildPublicProfilePage (T-111 · AC-7.1.1)", () => {
  it("öne çıkanlar yalnız Yayında ürünlerden, sırasıyla; arşivlenen sabit ürün sonda kalır", () => {
    const page = buildPublicProfilePage(input());
    expect(page.featured.map((p) => p.product_id)).toEqual(["d", "b"]);
    expect(page.products.map((p) => p.product_id)).toEqual(["a"]);
    expect(page.archived.map((p) => p.product_id)).toEqual(["c"]);
    expect(page.archived[0].archived).toBe(true);
  });

  it("kart alanları: kategori etiketi, olgunluk, platform etiketi, kapak ve rol", () => {
    const [card] = buildPublicProfilePage(input()).products;
    expect(card).toMatchObject({
      slug: "urun-a",
      role_label: "Frontend",
      period: { name: "2026 Bahar" },
      card: {
        name: "Ürün a",
        category: "Eğitim",
        maturity: "beta",
        platforms: [{ code: "web", label: "Web" }],
        coverUrl: "https://example.invalid/a.webp",
      },
    });
  });

  it("kapağı olmayan üründe yer tutucu çizilir (coverUrl null)", () => {
    const page = buildPublicProfilePage(input());
    expect(page.featured[0].card.coverUrl).toBeNull();
  });

  it("dönemler yalnız ürünlerin dönemleri, en yeni önce", () => {
    const page = buildPublicProfilePage(input());
    expect(page.periods.map((p) => p.name)).toEqual(["2026 Güz", "2026 Bahar"]);
  });

  it("show_periods kapalıysa dönem bölümü ve kartlardaki dönem boş", () => {
    const page = buildPublicProfilePage(input({ profile: { ...PROFILE, show_periods: false } }));
    expect(page.periods).toEqual([]);
    expect(
      [...page.featured, ...page.products, ...page.archived].every((p) => p.period === null),
    ).toBe(true);
  });

  it("vitrinde olmayan ya da eksik ürün atlanır, en fazla 3 öne çıkan", () => {
    const page = buildPublicProfilePage(
      input({
        memberships: [
          { product_id: "a", status: "published", role_label: null, featured_position: 1 },
          { product_id: "b", status: "published", role_label: null, featured_position: 2 },
          { product_id: "d", status: "published", role_label: null, featured_position: 3 },
          { product_id: "e", status: "published", role_label: null, featured_position: null },
          { product_id: "x", status: "draft", role_label: null, featured_position: null },
        ],
        products: [product("a"), product("b"), product("d"), product("e"), product("x")],
      }),
    );
    expect(page.featured).toHaveLength(3);
    expect(page.products.map((p) => p.product_id)).toEqual(["e"]);
  });

  it("ürünü olmayan profil boş listeler döndürür", () => {
    const page = buildPublicProfilePage(input({ memberships: [], products: [] }));
    expect(page).toMatchObject({ featured: [], products: [], archived: [], periods: [] });
  });
});

describe("buildPublicProfilePage · zaman çizelgesi (T-112 · AC-7.1.2)", () => {
  const timeline_row = {
    kind: "first_published",
    occurred_at: "2026-10-01T00:00:00Z",
    is_estimated: false,
    previous_maturity: null,
    new_maturity: null,
    previous_project_role: null,
    previous_role_label: null,
    project_role: null,
    role_label: null,
    period_name: "2026 Güz",
    period_starts_on: "2026-09-01",
    period_ends_on: "2026-12-31",
  };

  it("show_timeline kapalıysa çizelge yoktur (null)", () => {
    const page = buildPublicProfilePage(
      input({
        profile: { ...PROFILE, show_timeline: false },
        timeline_rows: [{ ...timeline_row, product_id: "a" }],
      }),
    );
    expect(page.timeline).toBeNull();
  });

  it("çizelge profilde listelenen ürünlerden, güncel rol ve arşiv bilgisiyle kurulur", () => {
    const page = buildPublicProfilePage(
      input({
        timeline_rows: [
          { ...timeline_row, product_id: "c" },
          { ...timeline_row, product_id: "listede-yok" },
        ],
      }),
    );
    const nodes = page.timeline?.flatMap((g) => g.nodes) ?? [];
    expect(nodes.map((n) => n.product_id)).toEqual(["c"]);
    expect(nodes[0]).toMatchObject({ name: "Ürün c", role_label: "Frontend", archived: true });
  });
});
