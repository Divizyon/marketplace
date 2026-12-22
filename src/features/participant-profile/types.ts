import type { FormState } from "@/shared/result";
import type { ProfileSection } from "./schemas";

/**
 * `marketplace.profiles` satırının bu task'ta okunan kısmı (divizyon-veri #255, T-108).
 * Satır yoksa değerler tablo varsayılanlarıyla doldurulur (`DEFAULT_PROFILE_SETTINGS`).
 * `is_public` okunmaz: profil gizlenemez (T-150, PO kararı 19 Ara 2026).
 */
export type ProfileSettings = {
  headline: string | null;
  bio: string | null;
  show_photo: boolean;
  show_periods: boolean;
  show_collaborators: boolean;
  show_timeline: boolean;
  accepts_contact_requests: boolean;
};

/** Bir kayıtta değiştirilebilen ayarlar: iletişim, bir bölüm ya da tanıtım (T-110, T-115, T-194). */
export type ProfileSettingsPatch = Partial<
  Pick<ProfileSettings, "headline" | "bio" | "accepts_contact_requests" | ProfileSection>
>;

/** Kısa başlık ve Hakkında yazısı (AC-7.1.1-02, T-194). */
export type ProfileAbout = Pick<ProfileSettings, "headline" | "bio">;

export type SetProfileAboutAction = (state: FormState, form_data: FormData) => Promise<FormState>;

/** Bölüm bazında Göster/Gizle ayarları (T-110 · AC-7.2.2-01). */
export type ProfilePrivacyData = {
  sections: Record<ProfileSection, boolean>;
};

/** Öne çıkarılabilecek ürün: üyesi olunan ve Yayında ürün (T-111). */
export type FeaturedProductOption = { product_id: string; name: string };

/** Öne çıkan ürün seçimi (T-111 · AC-7.1.1-04). `selected` sırasıyla, en fazla 3. */
export type FeaturedProductsData = {
  options: FeaturedProductOption[];
  selected: string[];
};

/**
 * Profil ayarları ekranının bütün verisi. `has_public_profile`: vitrine açık (Yayında ya da
 * Arşivlendi) en az bir ürünün ekibinde olmak; profil sayfası yalnız o zaman açılır (T-150).
 */
export type ProfileSettingsData = {
  user_id: string;
  has_public_profile: boolean;
  about: ProfileAbout;
  accepts_contact_requests: boolean;
  privacy: ProfilePrivacyData;
  featured: FeaturedProductsData;
};

/** `section`/`visible`: istenen değer; başarıda kaydedilen, hatada kaydedilemeyen değerdir. */
export type ProfileSectionState = FormState & { section?: ProfileSection; visible?: boolean };

export type SetProfileSectionAction = (
  state: ProfileSectionState,
  form_data: FormData,
) => Promise<ProfileSectionState>;

/** `product_ids`: başarıda kaydedilen seçim, sırasıyla. */
export type FeaturedProductsState = FormState & { product_ids?: string[] };

export type SetFeaturedProductsAction = (
  state: FeaturedProductsState,
  form_data: FormData,
) => Promise<FeaturedProductsState>;
