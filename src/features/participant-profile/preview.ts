import type { ProfileSettings, PublicProfilePreview, PublicProfileProductPreview } from "./types";

/** `marketplace.profiles` kolon varsayılanları (divizyon-veri #255). Satır yoksa bunlar geçerlidir. */
export const DEFAULT_PROFILE_SETTINGS: ProfileSettings = {
  is_public: false,
  headline: null,
  bio: null,
  show_photo: true,
  show_periods: true,
  show_badges: true,
  show_collaborators: true,
  show_timeline: true,
  accepts_contact_requests: false,
};

type PreviewInput = {
  user_id: string;
  settings: ProfileSettings;
  user: { name: string; surname: string; avatar_url: string | null };
  memberships: { product_id: string; project_role: string | null }[];
  hidden_product_ids: string[];
  featured: { product_id: string; position: number }[];
  /** `public_products`'tan dönen (vitrine açık) ürünler. */
  public_products: { id: string; name: string; status: string }[];
  role_labels: Map<string, string>;
};

/**
 * Ziyaretçinin göreceği profili `public_profiles` ve `public_profile_products` görünümlerinin
 * kuralıyla kurar (AC-7.2.1-02). Görünümler kapalı profilde satır döndürmediği için açmadan önceki
 * önizleme sahibin kendi verisinden hesaplanır:
 *  - fotoğraf yalnız `show_photo` açıksa,
 *  - ürünler yalnız vitrine açık olanlar (`public_products`) ve "adım görünmesin" işaretli olmayanlar.
 * Sıra: öne çıkanlar sırasıyla, sonra Türkçe ada göre.
 */
export function buildProfilePreview(input: PreviewInput): {
  profile: PublicProfilePreview;
  products: PublicProfileProductPreview[];
} {
  const { settings } = input;
  const hidden = new Set(input.hidden_product_ids);
  const featured = new Map(input.featured.map((f) => [f.product_id, f.position]));
  const role_by_product = new Map(input.memberships.map((m) => [m.product_id, m.project_role]));

  const products: PublicProfileProductPreview[] = input.public_products
    .filter((p) => role_by_product.has(p.id) && !hidden.has(p.id))
    .map((p) => {
      const project_role = role_by_product.get(p.id) ?? null;
      return {
        user_id: input.user_id,
        product_id: p.id,
        status: p.status,
        project_role,
        role_label: project_role ? (input.role_labels.get(project_role) ?? null) : null,
        featured_position: featured.get(p.id) ?? null,
        name: p.name,
      };
    })
    .sort((a, b) => {
      const fa = a.featured_position ?? Number.POSITIVE_INFINITY;
      const fb = b.featured_position ?? Number.POSITIVE_INFINITY;
      if (fa !== fb) return fa - fb;
      return a.name.localeCompare(b.name, "tr-TR");
    });

  return {
    profile: {
      user_id: input.user_id,
      name: input.user.name,
      surname: input.user.surname,
      avatar_url: settings.show_photo ? input.user.avatar_url : null,
      headline: settings.headline,
      bio: settings.bio,
      show_periods: settings.show_periods,
      show_badges: settings.show_badges,
      show_collaborators: settings.show_collaborators,
      show_timeline: settings.show_timeline,
      accepts_contact_requests: settings.accepts_contact_requests,
    },
    products,
  };
}
