import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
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
 * | canCreateProduct ✅     | marketplace.can_create_product()                     | Ürün oluşturma — buton görünürlüğü, sayfa |
 * | requireProductCreator ✅ | marketplace.can_create_product()                     | Ürün oluşturma — server action           |
 * | can_edit_team_identity ✅ | marketplace.can_edit_team_identity()               | Ekip logosu, kapağı, hikâyesi — arayüz   |
 * | require_team_identity_editor ✅ | marketplace.can_edit_team_identity()         | Ekip kimliği — server action, yükleme    |
 *
 * canCreateProduct / requireProductCreator (T-002 · CU-z8r3fe9afw · AC-1.1.1-09): ölçüt rol değil,
 * "Çekirdek katılımcı listesi"nde olmak (PO 10 Ara). Kural veritabanındadır (divizyon-veri #196,
 * 20261211074000); create_draft_product aynı kuralı uygular ve listede olmayana 42501 + hint
 * 'core_participant_required' döndürür. Tech Lead: oluşturma kuralı sunucu ve arayüzde aynıdır.
 *
 * Program Ekibi kendi ekibinin ürünü için karar veremez (onay, ret, yayından kaldırma, arşiv,
 * arşivden alma; PO 10 Ara). Kural yedi karar fonksiyonundadır (42501 + hint 'own_team_product');
 * arayüz ön kontrolü isProductMember ile yapılır (metin: features/review/own_team.ts).
 */

/** Listede olmayan kişi ürün oluşturmaya çalıştığında gösterilen metin (AC-1.1.1-09). */
export const PRODUCT_CREATOR_REQUIRED =
  "Yeni ürün oluşturma yetkiniz yok. Ürünü yalnızca çekirdek katılımcı listesindeki kişiler oluşturabilir.";

/** PostgREST hata ayrıntısı: 42501 + hint, yetki reddinin nedenini oturum hatasından ayırır. */
export function hasPermissionHint(
  error: { code?: string; hint?: string | null } | null | undefined,
  hint: "own_team_product" | "core_participant_required",
): boolean {
  return error?.code === "42501" && error.hint === hint;
}

/*
 * Yerel tip: can_create_product() (divizyon-veri #196) henüz üretilen tipte yok; Supabase CLI
 * bu repoda çalıştırılmadığı için decision/rpc.ts desenindeki gibi eklendi.
 * TODO(T-002): `npm run db:types` yenilenince bu tip kaldırılacak.
 */
type CreationFunctions = {
  can_create_product: { Args: Record<PropertyKey, never>; Returns: boolean };
};
type DatabaseWithCreationFunctions = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & CreationFunctions;
  };
};

/*
 * Yerel tip: can_edit_team_identity() (divizyon-veri #257, T-117) henüz üretilen tipte yok.
 * TODO(T-119): `npm run db:types` yenilenince bu tip kaldırılacak.
 */
type DatabaseWithTeamIdentity = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    Functions: Database["marketplace"]["Functions"] & {
      can_edit_team_identity: { Args: { p_team_id: string }; Returns: boolean };
    };
  };
};

async function creationPermission() {
  const supabase = await createClient();
  return (supabase as unknown as SupabaseClient<DatabaseWithCreationFunctions>)
    .schema("marketplace")
    .rpc("can_create_product");
}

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

/**
 * Oturumdaki kullanıcı yeni ürün oluşturabilir mi? Fırlatmaz; buton görünürlüğü ve sayfa kararı için.
 * Oturum yoksa false. Sorgu hatasında false döner ve loglanır (canViewProgramPanel kalıbı);
 * server action ayrıca requireProductCreator ile kontrol eder.
 */
export async function canCreateProduct(): Promise<boolean> {
  if (!(await getSessionUser())) return false;
  const { data, error } = await creationPermission();
  if (error) {
    console.error("[auth] can_create_product:", error.message);
    return false;
  }
  return data === true;
}

/**
 * Yeni ürün oluşturma yetkisi yoksa durdurur (server action'lar için). Oturum yoksa /login'e
 * yönlendirir; listede değilse PRODUCT_CREATOR_REQUIRED fırlatır; sorgu hatasında fırlatır,
 * böylece DB hatası yetki reddi gibi gösterilmez.
 */
export async function requireProductCreator(): Promise<void> {
  await requireUser();
  const { data, error } = await creationPermission();
  if (error) throw new Error(`Yetki kontrolü yapılamadı: ${error.message}`);
  if (data !== true) throw new Error(PRODUCT_CREATOR_REQUIRED);
}

export const TEAM_IDENTITY_EDITOR_REQUIRED = "Bu ekibin sayfasını düzenleme yetkiniz yok.";

/**
 * Oturumdaki kullanıcı ekibin logosunu, kapağını ve hikâyesini düzenleyebilir mi? (T-119 ·
 * AC-7.3.2-01). Kural veritabanındadır: aktif ekipte ekibin aktif üyeleri, pasif ekipte yalnız
 * Program Ekibi. Oturum yoksa false; sorgu hatasında fırlatır, böylece DB hatası yetki reddi gibi
 * gösterilmez.
 */
export async function can_edit_team_identity(team_id: string): Promise<boolean> {
  if (!(await getSessionUser())) return false;
  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as SupabaseClient<DatabaseWithTeamIdentity>)
    .schema("marketplace")
    .rpc("can_edit_team_identity", { p_team_id: team_id });
  if (error) throw new Error(`Yetki kontrolü yapılamadı: ${error.message}`);
  return data === true;
}

/** Ekip kimliğini düzenleyemeyen kullanıcıyı durdurur. Oturum yoksa /login'e yönlendirir. */
export async function require_team_identity_editor(team_id: string): Promise<void> {
  await requireUser();
  if (!(await can_edit_team_identity(team_id))) throw new Error(TEAM_IDENTITY_EDITOR_REQUIRED);
}
