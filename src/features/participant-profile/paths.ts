/** Profil ayarları ekranının adresi (T-109). */
export const PROFILE_SETTINGS_PATH = "/profile/settings";

/**
 * Herkese açık katılımcı profili (T-111 · AC-7.1.1). Adres `user_id` ile oluşur; ayrı kullanıcı adı
 * (slug) açık konudur. Kısa bağlantı `/p/<kod>` T-116'dadır.
 */
export function participantProfilePath(user_id: string): string {
  return `/participants/${user_id}`;
}
