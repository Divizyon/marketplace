import type { FormState } from "@/shared/result";

/**
 * `marketplace.profiles` satırının bu task'ta okunan kısmı (divizyon-veri #255, T-108).
 * Satır yoksa profil kapalıdır; değerler tablo varsayılanlarıyla doldurulur (`DEFAULT_PROFILE_SETTINGS`).
 */
export type ProfileSettings = {
  is_public: boolean;
  headline: string | null;
  bio: string | null;
  show_photo: boolean;
  show_periods: boolean;
  show_badges: boolean;
  show_collaborators: boolean;
  show_timeline: boolean;
  accepts_contact_requests: boolean;
};

/**
 * Ziyaretçi görünümü `marketplace.public_profiles` ile birebir aynı şekil. Profil kapalıyken
 * görünüm hiç satır döndürmediği için önizleme bu şekli sahibin kendi verisinden kurar
 * (`buildProfilePreview`). `updated_at` önizlemede yoktur; kayıt anında belli olur.
 */
export type PublicProfilePreview = {
  user_id: string;
  name: string;
  surname: string;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  show_periods: boolean;
  show_badges: boolean;
  show_collaborators: boolean;
  show_timeline: boolean;
  accepts_contact_requests: boolean;
};

/**
 * `marketplace.public_profile_products` şekli; ekranda gösterebilmek için ürün adı (`name`)
 * `public_products`'tan eklenmiştir.
 */
export type PublicProfileProductPreview = {
  user_id: string;
  product_id: string;
  status: string;
  project_role: string | null;
  role_label: string | null;
  featured_position: number | null;
  name: string;
};

export type ProfileVisibilityData = {
  is_public: boolean;
  preview: {
    profile: PublicProfilePreview;
    products: PublicProfileProductPreview[];
  };
};

/** `is_public`: istenen değer; başarıda kaydedilen, hatada kaydedilemeyen değerdir. */
export type ProfileVisibilityState = FormState & { is_public?: boolean };

export type SetProfileVisibilityAction = (
  state: ProfileVisibilityState,
  form_data: FormData,
) => Promise<ProfileVisibilityState>;
