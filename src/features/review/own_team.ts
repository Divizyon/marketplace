/**
 * Program Ekibi kendi ekibinin ürünü için karar veremez (PO 10 Ara 16:45 + 17:25; T-002 ·
 * CU-z8r3fe9afw). Kapsam: onay, ret, yayından kaldırma, arşivleme, arşivden alma. Kural "karar
 * anındaki ekibe" bakar ve veritabanındadır (divizyon-veri #196: 42501 + hint 'own_team_product');
 * arayüz düğmeleri pasifleştirir, action'lar RPC'den önce isProductMember ile ön kontrol yapar.
 *
 * Bu dosya istemci bileşenlerinde de kullanıldığı için server-only değildir.
 */

/** Pasif düğmenin `title`'ı, görünür açıklaması ve action hata mesajı (PO 17:25, madde 3). */
export const OWN_TEAM_PRODUCT = "Kendi ekibinizin ürünü için karar veremezsiniz";

/** Kuyruk ve listelerdeki rozet metni. */
export const OWN_TEAM_BADGE = "Kendi ekibiniz";
