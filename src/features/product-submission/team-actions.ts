"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { isProductOwner, requireProductMember, requireProductOwner } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseProducts } from "@/shared/cache/tags";
import { getActiveParticipants, getProjectRoles } from "./team-queries";
import {
  addProductMember,
  leaveProduct,
  removeProductMember,
  transferOwnership,
  updateMemberRole,
  type TeamRpcResult,
} from "./team-rpc";
import { isUuid, parseMemberId, parseNewMember, parseRoleChange } from "./team-schemas";
import type { TeamActionState } from "./team-types";
import { notify_ownership_transfer } from "./transfer-notify";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const TEAM_MESSAGES = {
  invalidRequest: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin.",
  duplicate: "Bu kişi zaten ürün ekibinde.",
  forbidden: "Bu işlem için yetkiniz yok.",
  ownerCannotBeRemoved:
    "Ürün Sahibi ekipten çıkarılamaz. Önce sahipliği ekipten başka birine devretmelisiniz.",
  owner_cannot_leave:
    "Ürün Sahibi olarak ekipten ayrılamazsınız. Önce sahipliği ekipten başka birine devretmelisiniz.",
  addFailed: "Üye şu an eklenemedi. Lütfen tekrar deneyin.",
  removeFailed: "Üye şu an çıkarılamadı. Lütfen tekrar deneyin.",
  roleFailed: "Rol şu an güncellenemedi. Lütfen tekrar deneyin.",
  leaveFailed: "Ekipten şu an ayrılamadınız. Lütfen tekrar deneyin.",
  transferTargetRequired: "Sahipliği devredeceğiniz üyeyi seçin.",
  transferTargetNotMember: "Seçilen kişi ürün ekibinde değil. Sayfayı yenileyip tekrar deneyin.",
  transferToSelf: "Sahiplik zaten sizde. Ekipten başka bir üye seçin.",
  transferStale: "Devir uygulanmadı. Sayfayı yenileyip güncel ekip durumunu kontrol edin.",
  transferFailed:
    "Sahiplik devredilemedi; Ürün Sahibi değişmedi. Sayfayı yenileyip tekrar deneyin.",
} as const;

/**
 * Ürün ekibi işlemleri (T-010 · US-1.3.1, T-016 · US-1.7.1). Yazma kalıbı: actions.ts (saveDraft).
 * Rol tabanlı izin matrisi yoktur (AC-1.7.1-02): ürün ekibindeki herkes görür, düzenler, gönderir ve
 * geri çeker; yalnızca üye ekleme/çıkarma (ve taslak silme, sahiplik devri) Ürün Sahibi'ndedir.
 *  1) oturum (requireUser) + yetki (lib/auth): ekleme ve çıkarma Ürün Sahibi'nde
 *     (requireProductOwner · AC-1.7.1-03), rol güncelleme ve ayrılma ürün ekibinin tüm üyelerinde
 *     (requireProductMember · AC-1.3.1-03)
 *  2) çalışma anı doğrulama: rol project_roles sözlüğünde, kişi aktif katılımcı listesinde
 *  3) veritabanı fonksiyonu (team-rpc.ts): üye satırı ve işlem kaydı tek işlemde yazılır; tablolara
 *     doğrudan yazılmaz. Kurallar (en az 1 üye, mükerrer üye, Ürün Sahibi ayrılamaz, rol zorunlu)
 *     fonksiyonun içinde de uygulanır.
 *
 * Ekip değişikliği incelemeye gitmez, kaydedildiği anda geçerlidir (ADR v8 §4.4 · AC-1.3.1-05).
 * Kullanıcı kimliği formdan alınmaz; fonksiyonlar oturumdaki kullanıcıyı (auth.uid()) kullanır.
 */
export async function addTeamMember(
  productId: string,
  _prev: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  if (!isUuid(productId)) return { error: TEAM_MESSAGES.invalidRequest };
  await requireUser(teamPath(productId));
  await requireProductOwner(productId);

  const supabase = await createClient();
  const [roles, participants] = await Promise.all([
    getProjectRoles(supabase),
    getActiveParticipants(supabase),
  ]);
  if (!roles.ok) return { error: roles.error };
  if (!participants.ok) return { error: participants.error };

  const parsed = parseNewMember(formData, {
    roles: new Set(roles.data.map((r) => r.value)),
    users: new Set(participants.data.map((p) => p.id)),
  });
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };

  const result = await addProductMember(supabase, {
    p_product_id: productId,
    p_user_id: parsed.data.user_id,
    p_project_role: parsed.data.project_role,
  });
  if (!result.ok) {
    // Birincil anahtar (product_id, user_id) ihlali: kişi zaten ekipte (AC-1.3.1-01).
    if (result.error.code === "23505") return { fieldErrors: { user_id: TEAM_MESSAGES.duplicate } };
    return { error: toMessage(result, TEAM_MESSAGES.addFailed, "add_product_member") };
  }
  return done(productId);
}

/** Rol güncelleme: ürün ekibindeki herkes (AC-1.3.1-03). */
export async function changeTeamMemberRole(
  productId: string,
  _prev: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  if (!isUuid(productId)) return { error: TEAM_MESSAGES.invalidRequest };
  await requireUser(teamPath(productId));
  await requireProductMember(productId);

  const supabase = await createClient();
  const roles = await getProjectRoles(supabase);
  if (!roles.ok) return { error: roles.error };

  const parsed = parseRoleChange(formData, new Set(roles.data.map((r) => r.value)));
  if (!parsed.ok) {
    return "fieldErrors" in parsed
      ? { fieldErrors: parsed.fieldErrors }
      : { error: TEAM_MESSAGES.invalidRequest };
  }

  const result = await updateMemberRole(supabase, {
    p_product_id: productId,
    p_user_id: parsed.data.user_id,
    p_project_role: parsed.data.project_role,
  });
  if (!result.ok)
    return { error: toMessage(result, TEAM_MESSAGES.roleFailed, "update_member_role") };
  return done(productId);
}

/**
 * Üye çıkarma: yalnızca Ürün Sahibi (AC-1.3.1-01 · AC-1.7.1-01/03). Ürün Sahibi, kendisi dahil,
 * çıkarılamaz (AC-1.7.1-04). Çıkarılan kişinin erişimi biter: sayfalar ve action'lar her istekte
 * requireProductMember ile üyeliği yeniden denetler.
 */
export async function removeTeamMember(
  productId: string,
  _prev: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  if (!isUuid(productId)) return { error: TEAM_MESSAGES.invalidRequest };
  await requireUser(teamPath(productId));
  await requireProductOwner(productId);

  const userId = parseMemberId(formData);
  if (!userId) return { error: TEAM_MESSAGES.invalidRequest };

  const supabase = await createClient();
  // İş kuralı (yetki değil): Ürün Sahibi satırı çıkarılmaz; önce sahiplik devri gerekir (US-1.7.2).
  // Veritabanı fonksiyonu da aynı kuralı uygular; burada kullanıcıya açık mesaj verilir.
  const target = await supabase
    .schema("marketplace")
    .from("product_members")
    .select("is_owner")
    .eq("product_id", productId)
    .eq("user_id", userId)
    .maybeSingle();
  if (target.error) {
    log("remove_product_member · üye okuma", target.error);
    return { error: TEAM_MESSAGES.removeFailed };
  }
  if (target.data?.is_owner) return { error: TEAM_MESSAGES.ownerCannotBeRemoved };

  const result = await removeProductMember(supabase, {
    p_product_id: productId,
    p_user_id: userId,
  });
  if (!result.ok) {
    return { error: toMessage(result, TEAM_MESSAGES.removeFailed, "remove_product_member") };
  }
  return done(productId);
}

/**
 * Ekipten ayrılma: Ürün Sahibi dışındaki üyeler (AC-1.3.1-03). Ürün Sahibi sahipliği devretmeden
 * (US-1.7.2 · T-017) ayrılamaz (AC-1.7.1-04): sunucu bunu veritabanına gitmeden denetler, veritabanı
 * fonksiyonu da ayrıca engeller; ekranda bu düğme Ürün Sahibi'ne gösterilmez. Başarılıysa ürüne erişim
 * biter, kullanıcı Ürünlerim'e yönlendirilir.
 */
export async function leaveTeam(productId: string): Promise<TeamActionState> {
  if (!isUuid(productId)) return { error: TEAM_MESSAGES.invalidRequest };
  await requireUser(teamPath(productId));
  await requireProductMember(productId);
  // İş kuralı (yetki değil): sahip önce sahipliği devretmeli. isProductOwner fırlatmaz.
  if (await isProductOwner(productId)) return { error: TEAM_MESSAGES.owner_cannot_leave };

  const supabase = await createClient();
  const result = await leaveProduct(supabase, { p_product_id: productId });
  if (!result.ok) return { error: toMessage(result, TEAM_MESSAGES.leaveFailed, "leave_product") };

  revalidatePath("/products");
  expireShowcaseProducts({ id: productId });
  redirect("/products");
}

/**
 * Sahiplik devri (T-017 · US-1.7.2): yalnızca Ürün Sahibi, ürün ekibindeki başka bir üyeye devreder
 * (AC-1.7.2-01). Devir tek veritabanı fonksiyonunda (team-rpc.ts · transfer_ownership) yapılır:
 * `is_owner` değişimi ve işlem kaydı (`activity_log`, kim ve ne zaman · AC-1.7.2-03) aynı işlemdedir;
 * hata olursa hiçbir şey yazılmaz, mevcut sahip korunur (AC-1.7.2-04). Ürünün durumu ve bilgileri
 * değişmez (AC-1.7.2-02).
 *
 * Yetkiler `is_owner`'dan okunduğu için (requireProductOwner) devirden sonra üye yönetimi, taslak silme
 * ve sahiplik devri kendiliğinden yeni sahibe geçer; eski sahip normal üye olarak kalır (AC-1.7.2-02).
 * Çift tıklamada ikinci çağrı artık sahip olmayan kişiden gelir: requireProductOwner ya da fonksiyon
 * reddeder, ikinci bir devir yazılmaz.
 */
export async function transferProductOwnership(
  productId: string,
  _prev: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  if (!isUuid(productId)) return { error: TEAM_MESSAGES.invalidRequest };
  const user = await requireUser(teamPath(productId));
  await requireProductOwner(productId);

  const newOwnerId = parseMemberId(formData);
  if (!newOwnerId) return { fieldErrors: { user_id: TEAM_MESSAGES.transferTargetRequired } };

  const supabase = await createClient();
  // Hedef ürün ekibinde olmalı ve sahip olmamalı; veritabanı fonksiyonu da ayrıca denetler.
  const target = await supabase
    .schema("marketplace")
    .from("product_members")
    .select("is_owner")
    .eq("product_id", productId)
    .eq("user_id", newOwnerId)
    .maybeSingle();
  if (target.error) {
    log("transfer_product_ownership · üye okuma", target.error);
    return { error: TEAM_MESSAGES.transferFailed };
  }
  if (!target.data) return { fieldErrors: { user_id: TEAM_MESSAGES.transferTargetNotMember } };
  if (target.data.is_owner) return { fieldErrors: { user_id: TEAM_MESSAGES.transferToSelf } };

  const result = await transferOwnership(supabase, {
    p_product_id: productId,
    p_new_owner_id: newOwnerId,
    p_expected_owner_id: user.id,
  });
  if (!result.ok) {
    return { error: toMessage(result, TEAM_MESSAGES.transferFailed, "transfer_product_ownership") };
  }

  if (!result.transferred) return { error: TEAM_MESSAGES.transferStale };

  // Yeni sahibe devir e-postası (AC-1.7.2-03): yalnızca devir `true` döndükten sonra, yanıttan sonra
  // (after) gönderilir. Bildirim hatası devri geri almaz, yalnızca kaydedilir (transfer-notify.ts).
  const actorId = user.id;
  after(() =>
    notify_ownership_transfer({
      product_id: productId,
      new_owner_id: newOwnerId,
      actor_id: actorId,
    }),
  );
  return done(productId);
}

function teamPath(productId: string) {
  return `/products/${productId}/team`;
}

function done(productId: string): TeamActionState {
  revalidatePath(teamPath(productId));
  expireShowcaseProducts({ id: productId });
  return { success: true };
}

/**
 * Veritabanı hatasını kullanıcı mesajına çevirir; iç hata metni kullanıcıya gösterilmez.
 * VARSAYIM: yetki ihlali `42501` (insufficient_privilege). Fonksiyonların kural ihlallerinde döndüğü
 * kodlar imzalarla birlikte netleşince burada ayrı mesajlara ayrılacak (README · bekleyenler).
 */
function toMessage(result: Extract<TeamRpcResult, { ok: false }>, fallback: string, where: string) {
  log(where, result.error);
  if (result.error.code === "42501") return TEAM_MESSAGES.forbidden;
  return fallback;
}

function log(where: string, error: PostgrestError | null) {
  console.error(`[product-submission] team · ${where}:`, error?.message ?? "bilinmeyen hata");
}
