import "server-only";

/**
 * YETKİ FONKSİYONLARI — TODO(Tech Lead)
 *
 * ADR v8 §4.2'ye göre bu fonksiyonları Tech Lead yazar; feature'lar yalnızca bunları çağırır.
 * Aşağıdaki imzalar boilerplate önerisidir. `ortak` ve `marketplace` şemaları hazır olunca
 * (2 Ara hedefi kaçtı, yeni tarih belirlenecek) doldurulacak. O zamana kadar çağrılırsa bilinçli olarak hata fırlatır.
 *
 * | Fonksiyon              | Kaynak                                   | ADR v8 §4.2 erişim satırı                |
 * | ---------------------- | ---------------------------------------- | ---------------------------------------- |
 * | requireProgramTeam     | ortak.user_roles (marketplace rolü)      | İnceleme, yayın, geri çevirme, arşiv     |
 * | requireProductMember   | marketplace.product_members              | Görüntüleme, düzenleme, gönderim         |
 * | requireProductOwner    | marketplace.product_members.is_owner     | Üye yönetimi, taslak silme, sahiplik devri |
 */
function notImplemented(name: string): never {
  throw new Error(`${name} henüz yazılmadı (TODO Tech Lead · lib/auth/permissions.ts).`);
}

export async function requireProgramTeam(): Promise<never> {
  return notImplemented("requireProgramTeam");
}

export async function requireProductMember(productId: string): Promise<never> {
  return notImplemented(`requireProductMember(${productId})`);
}

export async function requireProductOwner(productId: string): Promise<never> {
  return notImplemented(`requireProductOwner(${productId})`);
}
