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
 * | canCreateProduct       | açık (Tech Lead)                         | Ürün oluşturma — buton görünürlüğü, sayfa |
 * | requireProductCreator  | açık (Tech Lead)                         | Ürün oluşturma — server action           |
 *
 * canCreateProduct / requireProductCreator: T-002 (CU-z8r3fe9afw) için yalnızca imza olarak eklendi,
 * Tech Lead onayı bekliyor. Kimin ürün oluşturabileceği (her giriş yapan katılımcı mı, ortak.user_roles'ta
 * bir rol mü) açıktır; adlar ve gövde Tech Lead'dedir.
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

/** Oturumdaki kullanıcı yeni ürün oluşturabilir mi? Fırlatmaz; görünürlük ve sayfa kararı için. */
export async function canCreateProduct(): Promise<boolean> {
  return notImplemented("canCreateProduct");
}

/** Yeni ürün oluşturma yetkisi yoksa hata fırlatır (server action'lar için). */
export async function requireProductCreator(): Promise<void> {
  return notImplemented("requireProductCreator");
}
