import { describe, expect, it } from "vitest";
import { buildProfilePreview, DEFAULT_PROFILE_SETTINGS } from "./preview";

const USER_ID = "00000000-0000-4000-8000-000000000001";

function input(overrides: Partial<Parameters<typeof buildProfilePreview>[0]> = {}) {
  return {
    user_id: USER_ID,
    settings: DEFAULT_PROFILE_SETTINGS,
    user: { name: "Deneme", surname: "Katılımcı", avatar_url: "https://example.com/a.png" },
    memberships: [
      { product_id: "p-ilk", project_role: "frontend" },
      { product_id: "p-gizli", project_role: "backend" },
      { product_id: "p-taslak", project_role: "frontend" },
      { product_id: "p-ozel", project_role: null },
      { product_id: "p-arsiv", project_role: "design" },
    ],
    hidden_product_ids: ["p-gizli"],
    featured: [{ product_id: "p-arsiv", position: 1 }],
    // p-taslak vitrine açık değil: public_products'tan dönmez.
    public_products: [
      { id: "p-ilk", name: "Işık", status: "published" },
      { id: "p-gizli", name: "Gizli", status: "published" },
      { id: "p-ozel", name: "Çınar", status: "published" },
      { id: "p-arsiv", name: "Zeytin", status: "archived" },
      { id: "p-baskasi", name: "Başkasının", status: "published" },
    ],
    role_labels: new Map([
      ["frontend", "Frontend"],
      ["design", "Tasarım"],
    ]),
    ...overrides,
  };
}

describe("buildProfilePreview (T-109 · AC-7.2.1-02)", () => {
  it("yalnız üyesi olunan, vitrine açık ve gizlenmemiş ürünleri döndürür", () => {
    const { products } = buildProfilePreview(input());
    expect(products.map((p) => p.product_id)).toEqual(["p-arsiv", "p-ozel", "p-ilk"]);
  });

  it("öne çıkanlar önce, sonra Türkçe ada göre sıralanır", () => {
    const { products } = buildProfilePreview(input({ featured: [] }));
    expect(products.map((p) => p.name)).toEqual(["Çınar", "Işık", "Zeytin"]);
  });

  it("rol etiketi ve görünüm şekli public_profile_products ile aynıdır", () => {
    const { products } = buildProfilePreview(input());
    expect(products[0]).toEqual({
      user_id: USER_ID,
      product_id: "p-arsiv",
      status: "archived",
      project_role: "design",
      role_label: "Tasarım",
      featured_position: 1,
      name: "Zeytin",
    });
    expect(products[1].role_label).toBeNull();
  });

  it("fotoğraf yalnız show_photo açıkken döner", () => {
    expect(buildProfilePreview(input()).profile.avatar_url).toBe("https://example.com/a.png");
    const hidden = buildProfilePreview(
      input({ settings: { ...DEFAULT_PROFILE_SETTINGS, show_photo: false } }),
    );
    expect(hidden.profile.avatar_url).toBeNull();
  });

  it("satır yokken varsayılanlarla profil kapalı ve bölümler açıktır", () => {
    const { profile } = buildProfilePreview(input());
    expect(DEFAULT_PROFILE_SETTINGS.is_public).toBe(false);
    expect(profile).toMatchObject({
      name: "Deneme",
      surname: "Katılımcı",
      headline: null,
      bio: null,
      show_badges: true,
      accepts_contact_requests: false,
    });
  });
});
