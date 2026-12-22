"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseProducts } from "@/shared/cache/tags";
import type { FormState } from "@/shared/result";
import { participantProfilePath, PROFILE_SETTINGS_PATH } from "./paths";
import {
  insertProfileSettings,
  listEligibleFeaturedProductIds,
  replaceFeaturedProducts,
  updateProfileSettings,
} from "./rpc";
import { parseFeaturedProducts, parseProfileAbout, parseProfileSection } from "./schemas";
import type { FeaturedProductsState, ProfileSectionState, ProfileSettingsPatch } from "./types";

const SECTION_SAVE_ERROR = "Bölüm ayarı kaydedilemedi. Birazdan tekrar dene.";
const ABOUT_SAVE_ERROR = "Tanıtımın kaydedilemedi. Birazdan tekrar dene.";
const INVALID_INPUT_ERROR = "Geçersiz seçim. Sayfayı yenileyip tekrar dene.";
const NO_PERMISSION_ERROR = "Bu ayarı yalnızca profil sahibi değiştirebilir.";
const FEATURED_SAVE_ERROR = "Öne çıkan ürünler kaydedilemedi. Birazdan tekrar dene.";
const FEATURED_NOT_ELIGIBLE_ERROR =
  "Seçtiğin ürünlerden biri artık öne çıkarılamıyor. Sayfayı yenileyip tekrar dene.";

/**
 * Bir profil bölümünün Göster/Gizle ayarını kaydeder (T-110 · AC-7.2.2-01/04).
 *
 * - Oturum `requireUser` ile doğrulanır; satır her zaman oturum kullanıcısınınkidir (istemciden
 *   `user_id` alınmaz). RLS de yalnız sahibine yazma izni verir.
 * - Satır yoksa varsayılanlarla oluşturulur. `upsert` kullanılmaz (bkz. rpc.ts): önce güncellenir,
 *   satır yoksa eklenir; eşzamanlı ilk ekleme `23505` verirse güncelleme bir kez daha denenir.
 * - Yalnız seçilen bölümün kolonu gönderilir, böylece tetikleyici yalnız o ayarı izin kaydına yazar;
 *   değer değişmediyse kayıt düşmez.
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
  expireShowcaseProducts();
  return { success: true, section, visible };
}

/**
 * Kısa başlığı ve Hakkında yazısını kaydeder (AC-7.1.1-02, T-194). Satır her zaman oturum
 * kullanıcısınınkidir; boş alan silinir (`null`), sınırlar sunucuda da denetlenir.
 */
export async function setProfileAboutAction(
  _state: FormState,
  form_data: FormData,
): Promise<FormState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseProfileAbout(form_data);
  if (!parsed.ok) return { fieldErrors: parsed.field_errors };

  const { headline, bio } = parsed;
  const saved = await save(await createClient(), user.id, { headline, bio });
  if (saved !== "ok") {
    return { error: saved === "forbidden" ? NO_PERMISSION_ERROR : ABOUT_SAVE_ERROR };
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  revalidatePath(participantProfilePath(user.id));
  return { success: true };
}

/**
 * Öne çıkan ürünleri kaydeder (T-111 · AC-7.1.1-04): en fazla 3, verilen sırayla.
 *
 * - Oturum `requireUser` ile doğrulanır; satırlar her zaman oturum kullanıcısınındır (istemciden
 *   `user_id` alınmaz). RLS yalnız sahibine, bileşik yabancı anahtar yalnız üyesi olunan ürüne izin verir.
 * - Kaydetmeden önce her ürünün kullanıcının üyesi olduğu ve Yayında bir ürün olduğu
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
