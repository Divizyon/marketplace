/**
 * Herkese açık katılımcı profilinin adresi (T-111 · AC-7.1.1). Adres `user_id` ile oluşur; ayrı
 * kullanıcı adı (slug) açık konudur. Kısa bağlantı `/p/<kod>` T-116'dadır.
 *
 * Profil sayfası (T-111) ve vitrin ürün detayındaki ekip bağlantısı (T-028 · AC-3.2.1-03) aynı adresi
 * kullanır; feature'lar birbirinden import edemediği için burada durur (Tech Lead onayı, 16 Ara).
 */
export function participantProfilePath(user_id: string): string {
  return `/participants/${encodeURIComponent(user_id)}`;
}
