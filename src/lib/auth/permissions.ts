import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser, requireUser } from "./session";

/**
 * YETKİ FONKSİYONLARI — TODO(Tech Lead)
 *
 * ADR v8 §4.2'ye göre bu fonksiyonları Tech Lead yazar; feature'lar yalnızca bunları çağırır.
 * Aşağıdaki imzalar boilerplate önerisidir. `ortak` ve `marketplace` şemaları hazır olunca
 * (2 Ara hedefi kaçtı, yeni tarih belirlenecek) doldurulacak. Gövdesi henüz yazılmamış olanlar (✅ olmayanlar)
 * çağrılırsa bilinçli olarak hata fırlatır.
 *
 * | Fonksiyon              | Kaynak                                               | ADR v8 §4.2 erişim satırı                |
 * | ---------------------- | ---------------------------------------------------- | ---------------------------------------- |
 * | requireProgramTeam ✅   | ortak.has_permission('marketplace','products','read') | İnceleme, yayın, geri çevirme, arşiv     |
 * | isProgramTeam ✅        | ortak.has_permission('marketplace','products','read') | Program Ekibi mi? (yetkisizse false; sorgu hatasında fırlatır) |
 * | requireProductMember ✅ | marketplace.product_members                          | Görüntüleme, düzenleme, gönderim         |
 * | requireProductOwner ✅  | marketplace.product_members.is_owner                 | Üye yönetimi, taslak silme, sahiplik devri |
 * | isProductOwner ✅       | marketplace.product_members.is_owner                 | Ürün Sahibi mi? (fırlatmaz; arayüz görünürlüğü) |
 * | canCreateProduct       | oturum (session.ts · getSessionUser) ✅              | Ürün oluşturma — buton görünürlüğü, sayfa |
 * | requireProductCreator  | oturum (session.ts · requireUser) ✅                 | Ürün oluşturma — server action           |
 *
 * canCreateProduct / requireProductCreator: gövdeler Tech Lead onaylı (5 Ara, T-002 · CU-z8r3fe9afw).
 * Şimdilik oturum açan herkes ürün oluşturabilir; kim oluşturabilir kararı açıktır, rol gerekirse
 * gövdelere has_permission eklenir.
 */

async function programTeamPermission(action: "read" | "update" = "read") {
  const supabase = await createClient();
  return supabase.schema("ortak").rpc("has_permission", {
    p_app: "marketplace",
    p_resource: "products",
    p_action: action,
  });
}

/** Oturumu önceden doğrulanmış kullanıcıya panel bağlantısı gösterilebilir mi? */
export async function canViewProgramPanel(): Promise<boolean> {
  const { data, error } = await programTeamPermission();
  return !error && data === true;
}

/** Oturumdaki Program Ekibi üyesinin yayın ve ret işlemleri için yazma izni var mı? */
export async function canDecideMarketplaceProducts(): Promise<boolean> {
  const { data, error } = await programTeamPermission("update");
  return !error && data === true;
}

/** Oturumdaki kullanıcı Program Ekibi yetkisine sahip değilse durdurur. Oturum yoksa /login'e yönlendirir. */
export async function requireProgramTeam(): Promise<void> {
  await requireUser();
  const { data, error } = await programTeamPermission();
  if (error) throw new Error(`Yetki kontrolü yapılamadı: ${error.message}`);
  if (data !== true) throw new Error("Bu sayfa yalnızca Program Ekibine açıktır.");
}

export const PROGRAM_TEAM_REQUIRED = "Bu sayfa yalnızca Program Ekibine açıktır.";

/**
 * Oturumdaki kullanıcı Program Ekibi mi? (isProductMember'ın eşi; T-018 · TS-F2.1-002.)
 * Yetkisizse `false` döner; yetki sorgusu hatasında fırlatır, böylece DB hatası yetki reddi gibi
 * gösterilmez. Oturum yoksa /login'e yönlendirir.
 */
export async function isProgramTeam(): Promise<boolean> {
  await requireUser();
  const { data, error } = await programTeamPermission();
  if (error) throw new Error(`Yetki kontrolü yapılamadı: ${error.message}`);
  return data === true;
}

export const PRODUCT_MEMBERSHIP_REQUIRED = "Bu ürünün ekibinde değilsiniz.";

/** Oturumdaki kullanıcının ürün ekibi üyeliğini döndürür; sorgu hatasında fırlatır. */
export async function isProductMember(productId: string): Promise<boolean> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .rpc("is_product_member", { p_product_id: productId });
  if (error) throw new Error(`Üyelik kontrolü yapılamadı: ${error.message}`);
  return data === true;
}

/** Oturumdaki kullanıcı ürünün ekibinde değilse durdurur. Oturum yoksa /login'e yönlendirir. */
export async function requireProductMember(productId: string): Promise<void> {
  if (!(await isProductMember(productId))) throw new Error(PRODUCT_MEMBERSHIP_REQUIRED);
}

/**
 * Oturumdaki kullanıcı ürünün Ürün Sahibi mi? Sahip değilse false döner (fırlatmaz): düğme
 * görünürlüğü gibi arayüz kararları için. Yetki gerektiren işlemlerde requireProductOwner kullanılır.
 * Oturum yoksa /login'e yönlendirir; sorgu hatasında fırlatır.
 */
export async function isProductOwner(productId: string): Promise<boolean> {
  const user = await requireUser();
  const supabase = await createClient();
  // Üye kendi ürününün product_members satırlarını RLS ile okur; ayrı veritabanı fonksiyonu gerekmez.
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_members")
    .select("is_owner")
    .eq("product_id", productId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new Error(`Sahiplik kontrolü yapılamadı: ${error.message}`);
  return data?.is_owner === true;
}

/** Oturumdaki kullanıcı ürünün Ürün Sahibi değilse durdurur. Oturum yoksa /login'e yönlendirir. */
export async function requireProductOwner(productId: string): Promise<void> {
  if (!(await isProductOwner(productId))) {
    throw new Error("Bu işlemi yalnızca Ürün Sahibi yapabilir.");
  }
}

/** Oturumdaki kullanıcı yeni ürün oluşturabilir mi? Fırlatmaz; görünürlük ve sayfa kararı için. */
export async function canCreateProduct(): Promise<boolean> {
  // shortcut: kim ürün oluşturabilir kararı açık; şimdilik oturum açan herkes,
  // rol gerekirse burada has_permission eklenecek. Veritabanındaki
  // create_draft_product ile aynı kural.
  return Boolean(await getSessionUser());
}

/** Yeni ürün oluşturma yetkisi yoksa durdurur: oturum yoksa /login'e yönlendirir (server action'lar için). */
export async function requireProductCreator(): Promise<void> {
  // shortcut: kim ürün oluşturabilir kararı açık; şimdilik oturum açan herkes,
  // rol gerekirse burada has_permission eklenecek. Veritabanındaki
  // create_draft_product ile aynı kural.
  await requireUser();
}
