"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { optionalServerEnv } from "@/lib/env";
import { requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { checkLink } from "@/shared/link-check/link-check";
import { acceptsVideoAsLink } from "@/shared/units/units";
import { recordLinkCheck } from "./links-rpc";
import { isCheckedLinkType, parseVideoUrl } from "./links-schemas";
import type { CheckedLinkType, LinkCheckStatus, LinkType, ProductLink } from "./links-types";
import {
  buildSubmissionChecklist,
  type ChecklistField,
  isSubmittable,
  SUBMISSION_VERSION_FIELDS,
  type SubmitProductState,
} from "./submission-checklist";
import { SPRINT_REQUIRED_ERROR, sprintViolation } from "./schemas";
import { canSubmitFrom } from "./submit-rules";
import { productNoticePath, type SubmissionNoticeCode } from "./submission-notices";
import { notify_review_submission } from "./submission-notify";
import {
  buildSubmissionProof,
  isUsableProofKey,
  type SubmissionProofInput,
  VIDEO_PROOF_LINK_TYPE,
} from "./submission-proof";
import { getSubmissionCandidate } from "./submission-queries";
import { callSubmitProduct, callWithdrawProductSubmission } from "./submission-rpc";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const MESSAGES = {
  invalidForm: "Form bilgisi geçersiz. Sayfayı yenileyip tekrar deneyin.",
  notFound: "Ürün bulunamadı.",
  incomplete: "Ürün gönderilemedi: eksik ya da hatalı maddeler var. İşaretli maddeleri düzeltin.",
  // Tech Lead, 7 Ara: anahtar yoksa RPC çağrılmaz.
  unavailable: "İncelemeye gönderim şu anda kullanılamıyor.",
  unauthenticated: "Oturumunuz sona ermiş. Yeniden giriş yapıp tekrar deneyin.",
  rejected:
    "Gönderim veritabanı kontrolünden geçmedi. Bağlantıları ve görselleri kontrol edip tekrar deneyin.",
  failed: "Ürün şu an gönderilemedi. Biraz sonra tekrar deneyin.",
  withdrawFailed: "Başvuru şu an geri çekilemedi. Biraz sonra tekrar deneyin.",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * "İncelemeye Gönder" (T-014 · AC-1.5.2-01…03). Sıra:
 *  1) gizli alanlar: ürün kimliği ve kayıtlı sürüm; geçersizse işlem yok
 *  2) oturum + ürün ekibi üyeliği (lib/auth)
 *  3) imza anahtarı yoksa gönderim kapalı: RPC çağrılmaz (Tech Lead, 7 Ara)
 *  4) kayıtlı veri okunur: ürün taslak ya da yayından kaldırılmış olmalı (T-025 · US-2.5.2) ve sürüm formdakiyle AYNI METİN olmalı (DB'den gelen
 *     `updated_at` aynen kullanılır; JS `Date` mikrosaniyeyi kaybeder). Tutmazsa güncel durum
 *     yüklenir ve tekrar denemesi istenir
 *  5) Canlı Demo ve mağaza bağlantıları yeniden kontrol edilir ve sonuç kaydedilir (B-15)
 *  6) kontrol listesi kayıtlı veriyle yeniden çalışır; eksik/hatalı madde varsa gönderilmez ve
 *     maddeler alan hatalarıyla döner (AC-1.5.2-02, görsel kuralı AC-1.2.1-05 dahil)
 *     Yeni Medya ve Animasyon'da hiç demo/mağaza bağlantısı yoksa kayıtlı tanıtım videosu da
 *     aynı kurallarla kontrol edilir (T-157)
 *  7) doğrulanan ilk demo/mağaza bağlantısı imzalanır ve `submit_product` kanıt başlığıyla çağrılır;
 *     yoksa (yalnız Yeni Medya ve Animasyon) doğrulanan video `video` türüyle imzalanır (T-157)
 *  8) yeni sürüm dönerse Program Ekibi'ne e-posta yanıttan sonra (`after`) gönderilir ve sayfa "gönderildi"
 *     mesajıyla açılır; `null` dönerse güncel durum yüklenir ve tekrar denemesi istenir
 *
 * Kullanıcı kimliği formdan alınmaz. Form verisi yalnızca ürünü ve sürümü belirtir; kontrol edilen
 * her şey veritabanındaki kayıttan okunur.
 */
export async function submitProduct(
  _prev: SubmitProductState,
  formData: FormData,
): Promise<SubmitProductState> {
  const form = readVersionForm(formData);
  const user = await requireUser(form ? `/products/${form.id}` : "/products");
  if (!form) return { error: MESSAGES.invalidForm };
  const { id, updatedAt } = form;

  await requireProductMember(id);

  const proofKey = optionalServerEnv().MARKETPLACE_SUBMISSION_PROOF_KEY;
  if (!isUsableProofKey(proofKey)) {
    // Anahtarın kendisi ya da uzunluğu loga yazılmaz.
    console.warn("[product-submission] submission_proof_key_missing:", id);
    return { error: MESSAGES.unavailable };
  }

  const candidate = await getSubmissionCandidate(id);
  if (!candidate.ok) return { error: candidate.error };
  if (candidate.data.kind === "not_found") return { error: MESSAGES.notFound };
  const product = candidate.data.product;
  if (!canSubmitFrom(product.status) || product.updated_at !== updatedAt) {
    reloadWithNotice(id, "submit_stale");
  }

  const links = await recheckLinks(id, product.links);
  const video = await recheckVideo(product.unit, product.video_url, links);
  const items = buildSubmissionChecklist({
    productId: id,
    fields: product.fields,
    links,
    images: product.images,
    imagesUploading: false,
    team: product.team,
    unit: product.unit,
    video,
  });

  if (!isSubmittable(items)) {
    const failed = items.filter((item) => item.state !== "done");
    const fieldErrors: Partial<Record<ChecklistField, string>> = {};
    for (const item of failed) {
      if (item.target.kind === "field" && item.message) {
        fieldErrors[item.target.field] = item.message;
      }
    }
    // Kaydedilen yeni bağlantı sonuçları sayfaya da gelsin; sürüm değişmediği için form korunur.
    revalidatePath(`/products/${id}`);
    return {
      error: MESSAGES.incomplete,
      fieldErrors,
      failed: failed.map(({ id: itemId, label, message }) => ({ id: itemId, label, message })),
      links: links.map(({ link_type, check_status }) => ({ link_type, check_status })),
    };
  }

  // Liste tamamsa en az bir demo/mağaza bağlantısı ya da (Yeni Medya, Animasyon) video bu istekte
  // doğrulanmıştır. Bağlantı varsa bugünkü kanıt, yoksa video kanıtı gönderilir (T-157).
  const verified = links.find(
    (link): link is ProductLink & { link_type: CheckedLinkType } =>
      isCheckedLinkType(link.link_type) && link.check_status === "ok",
  );
  const proven: Pick<SubmissionProofInput, "linkType" | "url"> | null = verified
    ? { linkType: verified.link_type, url: verified.url }
    : video?.check_status === "ok" && video.url
      ? { linkType: VIDEO_PROOF_LINK_TYPE, url: video.url }
      : null;
  if (!proven) return { error: MESSAGES.incomplete };

  const proof = buildSubmissionProof(
    { userId: user.id, productId: id, version: product.updated_at, ...proven },
    proofKey,
  );
  const supabase = await createClient();
  const result = await callSubmitProduct(
    supabase,
    { p_product_id: id, p_updated_at: product.updated_at },
    proof,
  );

  if (!result.ok) {
    switch (result.kind) {
      case "conflict":
        reloadWithNotice(id, "submit_stale");
      case "unauthenticated":
        return { error: MESSAGES.unauthenticated };
      case "rejected":
        // T-001: kaynak "Sprint case" iken sprint boş (divizyon-veri #189).
        if (sprintViolation(result.error) === "required") return { error: SPRINT_REQUIRED_ERROR };
        log("submitProduct · submit_product (23514)", result.error);
        return { error: MESSAGES.rejected };
      case "rpc":
        log("submitProduct · submit_product", result.error);
        return { error: MESSAGES.failed };
    }
  }

  // Bildirim yalnızca yeni sürüm döndüğünde, yanıttan sonra; hatası geçişi geri almaz (AC-1.5.2-03).
  const product_name = product.fields.name ?? null;
  after(async () => {
    await notify_review_submission({ product_id: id, product_name });
  });
  reloadWithNotice(id, "submitted");
}

/**
 * "Başvuruyu Geri Çek" (T-014 · AC-1.5.2-05, 06). Kanıt başlığı ve imza anahtarı gerekmez.
 * Sürüm, sayfanın DB'den okuduğu `updated_at` metnidir ve aynen iletilir. `null` dönerse Program
 * Ekibi bu arada karar vermiş ya da durum değişmiştir: güncel durum yüklenir ve bilgi verilir.
 */
export async function withdrawSubmission(
  _prev: SubmitProductState,
  formData: FormData,
): Promise<SubmitProductState> {
  const form = readVersionForm(formData);
  await requireUser(form ? `/products/${form.id}` : "/products");
  if (!form) return { error: MESSAGES.invalidForm };
  const { id, updatedAt } = form;

  await requireProductMember(id);

  const supabase = await createClient();
  const result = await callWithdrawProductSubmission(supabase, {
    p_product_id: id,
    p_updated_at: updatedAt,
  });
  if (!result.ok) {
    switch (result.kind) {
      case "conflict":
        reloadWithNotice(id, "withdraw_stale");
      case "unauthenticated":
        return { error: MESSAGES.unauthenticated };
      case "rejected":
      case "rpc":
        log("withdrawSubmission · withdraw_product_submission", result.error);
        return { error: MESSAGES.withdrawFailed };
    }
  }
  reloadWithNotice(id, "withdrawn");
}

/** Ürün sayfası güncel durumla yeniden okunur ve bilgi mesajıyla açılır (redirect fırlatır). */
function reloadWithNotice(productId: string, notice: SubmissionNoticeCode): never {
  revalidatePath(`/products/${productId}`);
  redirect(productNoticePath(productId, notice));
}

function readVersionForm(formData: FormData): { id: string; updatedAt: string } | null {
  const id = readField(formData, SUBMISSION_VERSION_FIELDS.id);
  const updatedAt = readField(formData, SUBMISSION_VERSION_FIELDS.updatedAt);
  return UUID.test(id) && !Number.isNaN(Date.parse(updatedAt)) ? { id, updatedAt } : null;
}

/**
 * Canlı Demo ve mağaza bağlantılarını yeniden kontrol eder (B-15). Sonuç record_link_check ile
 * kaydedilir; kayıt başarısız olsa da karar bu kontrolün sonucuyla verilir (kayıtlı eski sonuç
 * kullanılmaz). Adresler veritabanından gelir, formdan değil.
 */
async function recheckLinks(productId: string, links: ProductLink[]): Promise<ProductLink[]> {
  const checked = links.filter((link): link is ProductLink & { link_type: CheckedLinkType } =>
    isCheckedLinkType(link.link_type),
  );
  if (checked.length === 0) return links;

  const statuses = await Promise.all(checked.map((link) => checkLink(link.link_type, link.url)));
  const fresh = new Map<LinkType, LinkCheckStatus>(
    checked.map((link, i) => [link.link_type, statuses[i]]),
  );

  const supabase = await createClient();
  const recorded = await Promise.all(
    checked.map((link, i) =>
      recordLinkCheck(supabase, {
        p_product_id: productId,
        p_link_type: link.link_type,
        p_url: link.url,
        p_status: statuses[i],
      }),
    ),
  );
  recorded.forEach((result) => {
    if (!result.ok && result.kind === "rpc") log("submitProduct · record_link_check", result.error);
  });

  return links.map((link) =>
    fresh.has(link.link_type) ? { ...link, check_status: fresh.get(link.link_type) ?? null } : link,
  );
}

/**
 * Tanıtım videosu kontrolü (T-157): yalnız birim Yazılım değilse, üründe hiç demo/mağaza
 * bağlantısı yoksa ve kayıtlı video geçerli biçimdeyse (YouTube, Loom, Vimeo) adres diğer
 * bağlantılarla aynı kurallarla kontrol edilir (B-15; mağaza istisnası yok). Kontrol edilmeyen
 * video `null` döner ve listede sayılmaz. Adres DB'den gelir, formdan değil; sonuç kaydedilmez.
 */
async function recheckVideo(
  unit: string | null,
  videoUrl: string | null,
  links: readonly ProductLink[],
): Promise<{ url: string; check_status: LinkCheckStatus } | null> {
  if (!acceptsVideoAsLink(unit) || !videoUrl || parseVideoUrl(videoUrl) === null) return null;
  // Demo ya da mağaza bağlantısı varsa (çalışmasa da) DB video kanıtını kabul etmez
  // (`product_video_only_link`): video kontrol edilmez, karar bağlantınındır.
  if (links.some((link) => isCheckedLinkType(link.link_type))) return null;
  return { url: videoUrl, check_status: await checkLink("live_demo", videoUrl) };
}

function readField(formData: FormData, name: string): string {
  const raw = formData.get(name);
  return typeof raw === "string" ? raw.trim() : "";
}

function log(where: string, error: PostgrestError | null) {
  console.error(`[product-submission] ${where}:`, error?.message ?? "bilinmeyen hata");
}
