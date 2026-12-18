"use server";

import { revalidatePath } from "next/cache";
import { isProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { participantProfilePath, PROFILE_SETTINGS_PATH } from "./paths";
import {
  deleteHiddenProduct,
  insertHiddenProduct,
  insertProfileSettings,
  listEligibleFeaturedProductIds,
  replaceFeaturedProducts,
  updateProfileSettings,
} from "./rpc";
import {
  parseFeaturedProducts,
  parseProductHidden,
  parseProfileSection,
  parseProfileVisibility,
} from "./schemas";
import type {
  FeaturedProductsState,
  ProductHiddenState,
  ProfileSectionState,
  ProfileSettingsPatch,
  ProfileVisibilityState,
} from "./types";

const SAVE_ERROR = "Profil görünürlüğü kaydedilemedi. Birazdan tekrar dene.";
const SECTION_SAVE_ERROR = "Bölüm ayarı kaydedilemedi. Birazdan tekrar dene.";
const PRODUCT_SAVE_ERROR = "Ürün ayarı kaydedilemedi. Birazdan tekrar dene.";
const INVALID_INPUT_ERROR = "Geçersiz seçim. Sayfayı yenileyip tekrar dene.";
const NO_PERMISSION_ERROR = "Bu ayarı yalnızca profil sahibi değiştirebilir.";
const NOT_MEMBER_ERROR = "Bu ürünün ekibinde değilsin. Sayfayı yenileyip tekrar dene.";
const FEATURED_SAVE_ERROR = "Öne çıkan ürünler kaydedilemedi. Birazdan tekrar dene.";
const FEATURED_NOT_ELIGIBLE_ERROR =
  "Seçtiğin ürünlerden biri artık öne çıkarılamıyor. Sayfayı yenileyip tekrar dene.";

/**
 * "Profilim herkese açık olsun" seçeneğini kaydeder (T-109 · AC-7.2.1-01/04).
 *
 * - Oturum `requireUser` ile doğrulanır; satır her zaman oturum kullanıcısınınkidir (istemciden
 *   `user_id` alınmaz). RLS de yalnız sahibine yazma izni verir.
 * - Satır yoksa varsayılanlarla oluşturulur. `upsert` kullanılmaz (bkz. rpc.ts): önce güncellenir,
 *   satır yoksa eklenir; eşzamanlı ilk ekleme `23505` verirse güncelleme bir kez daha denenir.
 * - İzin kaydı (`profile_consent_log`) veritabanı tetikleyicisiyle yazılır; değer değişmediyse kayıt
 *   düşmez, bu yüzden mükerrer tıklama mükerrer kayıt oluşturmaz.
 */
export async function setProfileVisibilityAction(
  _state: ProfileVisibilityState,
  form_data: FormData,
): Promise<ProfileVisibilityState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseProfileVisibility(form_data);
  if (!parsed.ok) return { error: INVALID_INPUT_ERROR };
  const { is_public } = parsed;

  const supabase = await createClient();
  const saved = await save(supabase, user.id, { is_public });
  if (saved !== "ok") {
    return { error: saved === "forbidden" ? NO_PERMISSION_ERROR : SAVE_ERROR, is_public };
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  return { success: true, is_public };
}

/**
 * Bir profil bölümünün Göster/Gizle ayarını kaydeder (T-110 · AC-7.2.2-01/04). Görünürlükle aynı
 * kayıt yolunu kullanır; yalnız seçilen bölümün kolonu gönderilir, böylece tetikleyici yalnız o
 * ayarı izin kaydına yazar.
 */
export async function setProfileSectionAction(
  _state: ProfileSectionState,
  form_data: FormData,
): Promise<ProfileSectionState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseProfileSection(form_data);
  if (!parsed.ok) return { error: INVALID_INPUT_ERROR };
  const { section, visible } = parsed;

  const supabase = await createClient();
  const saved = await save(supabase, user.id, { [section]: visible });
  if (saved !== "ok") {
    return {
      error: saved === "forbidden" ? NO_PERMISSION_ERROR : SECTION_SAVE_ERROR,
      section,
      visible,
    };
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  return { success: true, section, visible };
}

/**
 * "Bu üründe adım görünmesin" seçeneğini kaydeder (T-110 · AC-7.2.2-02..04).
 *
 * - İşaretlemek `profile_hidden_products`'a satır ekler, kaldırmak satırı siler. `product_members`'a
 *   dokunulmaz: üyelik ve yetkiler değişmez (AC-7.2.2-03).
 * - İşaretlemeden önce üyelik `lib/auth` ile kontrol edilir; veritabanı da bileşik yabancı anahtarla
 *   üyeliği zorunlu kılar (23503).
 * - Zaten işaretliyse (23505) ya da zaten kaldırılmışsa sonuç başarıdır: mükerrer tıklama mükerrer
 *   kayıt oluşturmaz. İzin kaydını tetikleyici yazar.
 */
export async function setProductHiddenAction(
  _state: ProductHiddenState,
  form_data: FormData,
): Promise<ProductHiddenState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseProductHidden(form_data);
  if (!parsed.ok) return { error: INVALID_INPUT_ERROR };
  const { product_id, hidden } = parsed;
  const failure = (error: string): ProductHiddenState => ({ error, product_id, hidden });

  const supabase = await createClient();
  if (hidden) {
    let member: boolean;
    try {
      member = await isProductMember(product_id);
    } catch (error) {
      console.error("[participant-profile] is_product_member", (error as Error).message);
      return failure(PRODUCT_SAVE_ERROR);
    }
    if (!member) return failure(NOT_MEMBER_ERROR);

    const { error } = await insertHiddenProduct(supabase, user.id, product_id);
    if (error && error.code !== "23505") {
      console.error("[participant-profile] profile_hidden_products insert", error.code);
      if (error.code === "23503") return failure(NOT_MEMBER_ERROR);
      return failure(error.code === "42501" ? NO_PERMISSION_ERROR : PRODUCT_SAVE_ERROR);
    }
  } else {
    const { error } = await deleteHiddenProduct(supabase, user.id, product_id);
    if (error) {
      console.error("[participant-profile] profile_hidden_products delete", error.code);
      return failure(error.code === "42501" ? NO_PERMISSION_ERROR : PRODUCT_SAVE_ERROR);
    }
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  return { success: true, product_id, hidden };
}

/**
 * Öne çıkan ürünleri kaydeder (T-111 · AC-7.1.1-04): en fazla 3, verilen sırayla.
 *
 * - Oturum `requireUser` ile doğrulanır; satırlar her zaman oturum kullanıcısınındır (istemciden
 *   `user_id` alınmaz). RLS yalnız sahibine, bileşik yabancı anahtar yalnız üyesi olunan ürüne izin verir.
 * - Kaydetmeden önce her ürünün kullanıcının üyesi olduğu, Yayında ve adı gizlenmemiş bir ürün olduğu
 *   sunucuda doğrulanır; ekran atlansa da başka ürün sabitlenemez.
 * - Aynı seçimin yeniden gönderilmesi aynı sonucu verir; mükerrer satır oluşmaz (birincil anahtar).
 */
export async function setFeaturedProductsAction(
  _state: FeaturedProductsState,
  form_data: FormData,
): Promise<FeaturedProductsState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseFeaturedProducts(form_data);
  if (!parsed.ok) return { error: INVALID_INPUT_ERROR };
  const { product_ids } = parsed;

  const supabase = await createClient();
  if (product_ids.length > 0) {
    const eligible = await listEligibleFeaturedProductIds(supabase, user.id, product_ids);
    if (eligible.error) {
      console.error("[participant-profile] eligible featured products", eligible.error.code);
      return { error: FEATURED_SAVE_ERROR };
    }
    const allowed = new Set(eligible.data);
    if (product_ids.some((id) => !allowed.has(id))) return { error: FEATURED_NOT_ELIGIBLE_ERROR };
  }

  const { error } = await replaceFeaturedProducts(supabase, user.id, product_ids);
  if (error) {
    console.error("[participant-profile] profile_featured_products", error.code);
    if (error.code === "23503") return { error: FEATURED_NOT_ELIGIBLE_ERROR };
    return { error: error.code === "42501" ? NO_PERMISSION_ERROR : FEATURED_SAVE_ERROR };
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  revalidatePath(participantProfilePath(user.id));
  return { success: true, product_ids };
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function save(
  supabase: ServerClient,
  user_id: string,
  patch: ProfileSettingsPatch,
): Promise<"ok" | "forbidden" | "error"> {
  const updated = await updateProfileSettings(supabase, user_id, patch);
  if (updated.error) return report("update", updated.error.code);
  if (updated.data.length > 0) return "ok";

  const inserted = await insertProfileSettings(supabase, user_id, patch);
  if (!inserted.error) return "ok";
  if (inserted.error.code !== "23505") return report("insert", inserted.error.code);

  // Satırı aynı anda başka bir istek oluşturdu: güncellemeyi bir kez daha dene.
  const retried = await updateProfileSettings(supabase, user_id, patch);
  if (retried.error) return report("update (retry)", retried.error.code);
  return retried.data.length > 0 ? "ok" : report("update (retry)", "no_row");
}

function report(step: string, code: string): "forbidden" | "error" {
  console.error("[participant-profile] profiles", step, code);
  return code === "42501" ? "forbidden" : "error";
}
