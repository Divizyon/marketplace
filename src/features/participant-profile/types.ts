import type { FormState } from "@/shared/result";
import type { ProductStatus } from "@/shared/product-status";
import type { ProfileSection } from "./schemas";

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

/** Bir kayıtta değiştirilebilen profil ayarları: görünürlük, iletişim ya da tek bir bölüm (T-109, T-110, T-115). */
export type ProfileSettingsPatch = Partial<
  Pick<ProfileSettings, "is_public" | "accepts_contact_requests" | ProfileSection>
>;

/** Profil ayarlarında üyesi olunan ürün (T-110 · AC-7.2.2-02). `name` taslakta boş olabilir. */
export type MemberProduct = {
  product_id: string;
  name: string | null;
  status: ProductStatus;
  hidden: boolean;
};

/** Bölüm ve ürün bazında gizlilik ayarları (T-110 · AC-7.2.2-01/02). */
export type ProfilePrivacyData = {
  sections: Record<ProfileSection, boolean>;
  products: MemberProduct[];
};

/** Öne çıkarılabilecek ürün: üyesi olunan, Yayında ve adı gizlenmemiş ürün (T-111). */
export type FeaturedProductOption = { product_id: string; name: string };

/** Öne çıkan ürün seçimi (T-111 · AC-7.1.1-04). `selected` sırasıyla, en fazla 3. */
export type FeaturedProductsData = {
  options: FeaturedProductOption[];
  selected: string[];
};

/** Profil ayarları ekranının bütün verisi. */
export type ProfileSettingsData = {
  user_id: string;
  visibility: ProfileVisibilityData;
  privacy: ProfilePrivacyData;
  featured: FeaturedProductsData;
};

/** `section`/`visible`: istenen değer; başarıda kaydedilen, hatada kaydedilemeyen değerdir. */
export type ProfileSectionState = FormState & { section?: ProfileSection; visible?: boolean };

export type SetProfileSectionAction = (
  state: ProfileSectionState,
  form_data: FormData,
) => Promise<ProfileSectionState>;

/** `product_id`/`hidden`: istenen değer; başarıda kaydedilen, hatada kaydedilemeyen değerdir. */
export type ProductHiddenState = FormState & { product_id?: string; hidden?: boolean };

export type SetProductHiddenAction = (
  state: ProductHiddenState,
  form_data: FormData,
) => Promise<ProductHiddenState>;

/** `product_ids`: başarıda kaydedilen seçim, sırasıyla. */
export type FeaturedProductsState = FormState & { product_ids?: string[] };

export type SetFeaturedProductsAction = (
  state: FeaturedProductsState,
  form_data: FormData,
) => Promise<FeaturedProductsState>;
