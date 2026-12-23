"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseProducts } from "@/shared/cache/tags";
import type { FormState } from "@/shared/result";
import { hasLiveEligibleLink, listProductFormOptions } from "./queries";
import { diffRevision } from "@/shared/revision/revision-diff";
import type { RevisionChanges } from "@/shared/revision/revision-fields";
import { checkImagesComplete } from "./image-rules";
import { currentRevisionImages } from "./revision-images";
import { checkedRevisionLinks, currentRevisionLinks, currentRevisionVideo } from "./revision-links";
import { checkLink } from "@/shared/link-check/link-check";
import { getOpenRevision, getPublishedRevisionValues } from "./revision-queries";
import {
  saveProductRevision,
  setProductMaturity,
  submitProductRevision,
  withdrawProductRevision,
} from "./revision-rpc";
import {
  parseMaturityVersion,
  parseRevisionRef,
  parseRevisionSaveVersion,
  prepareRevisionFormData,
  toRevisionValues,
} from "./revision-schemas";
import type { MaturityActionState, RevisionActionState } from "./revision-types";
import {
  isMaturityAllowed,
  MATURITY_LIVE_LOCKED_ERROR,
  maturityLiveLockedError,
  parseProductForSubmission,
  SPRINT_INVALID_ERROR,
  SPRINT_REQUIRED_ERROR,
  sprintViolation,
  toAllowedCodes,
  unitForCategory,
} from "./schemas";
import { parseVideoUrl } from "./links-schemas";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
// Çakışma mesajları AC-1.1.5-06: ne olduğu, üzerine yazılmadığı ve ne yapılacağı söylenir.
const MESSAGES = {
  invalidForm: "Form bilgisi geçersiz. Sayfayı yenileyip tekrar deneyin.",
  notFound: "Ürün bulunamadı.",
  notPublished:
    "Bu ürün yayında değil; güncelleme yalnızca yayındaki üründe yapılır. Sayfayı yenileyin.",
  publishedSlugInvalid:
    "Sayfa adresi yayındaki değeriyle geçersiz; değiştirilemediği için Program Ekibi'yle iletişime geçin.",
  noChanges: "Kaydedilecek değişiklik yok; alanlar yayındaki sürümle aynı.",
  saveConflict:
    "Bu güncelleme başka bir yerde daha yeni kaydedilmiş ya da incelemeye gönderilmiş. Üzerine yazılmadı; sayfayı yenileyip değişikliklerinizi tekrar uygulayın.",
  saveFailed: "Güncelleme şu an kaydedilemedi. Lütfen tekrar deneyin.",
  nothingToSubmit: "Gönderilecek değişiklik yok; önce değişikliklerinizi kaydedin.",
  submitConflict:
    "Bu güncelleme başka bir yerde değiştirilmiş ya da zaten incelemeye gönderilmiş. Gönderilmedi; sayfayı yenileyip son hâlini kontrol edin.",
  submitFailed: "Güncelleme şu an incelemeye gönderilemedi. Lütfen tekrar deneyin.",
  imagesIncomplete:
    "Görseller incelemeye gönderilemedi: 1 kapak ve 2–8 galeri görseli gerekli. Görselleri tamamlayıp tekrar gönderin.",
  imagesInvalid:
    "Güncelleme kaydedilemedi: görsel listesi geçersiz ya da dosyalardan biri bulunamadı. Sayfayı yenileyip tekrar deneyin.",
  linksInvalid:
    "Güncelleme kaydedilemedi: bağlantı ya da video önerisi geçersiz. Bağlantılar sayfasını yenileyip kontrol edin.",
  saveInvalid:
    "Güncelleme kaydedilemedi: önerilen değerlerden biri kurallara uymuyor. Sayfayı yenileyip tekrar deneyin.",
  submitInvalid:
    "Güncelleme incelemeye gönderilemedi: görseller (1 kapak, 2–8 galeri) ya da bağlantılar (en az 1 Canlı Demo, App Store ya da Play Store) eksik. Kontrol edip tekrar gönderin.",
  linksMissing:
    "Güncelleme incelemeye gönderilemedi: en az 1 Canlı Demo, App Store ya da Play Store bağlantısı gerekli. Bağlantılar sayfasında ekleyip tekrar gönderin.",
  linksFailed:
    "Güncelleme incelemeye gönderilemedi: önerilen Canlı Demo, App Store ya da Play Store bağlantılarının hiçbirine erişilemedi. Bağlantıları kontrol edip tekrar gönderin.",
  withdrawConflict:
    "Bu güncelleme için az önce karar verildi ya da güncelleme zaten geri çekildi. Sayfayı yenileyip son durumu görün.",
  withdrawFailed: "Güncelleme şu an geri çekilemedi. Lütfen tekrar deneyin.",
  maturityInvalid: "Listeden geçerli bir olgunluk seviyesi seçin.",
  maturityConflict:
    "Olgunluk seviyesi kaydedilmedi: başka biri ürünü daha yeni kaydetmiş ya da ürün artık yayında değil. Üzerine yazılmadı; sayfayı yenileyip tekrar deneyin.",
  maturityFailed: "Olgunluk seviyesi şu an kaydedilemedi. Lütfen tekrar deneyin.",
} as const;

const productPath = (productId: string) => `/products/${productId}`;

/**
 * Yayındaki ürünün güncellemesini taslak revizyon olarak kaydeder (US-1.1.5 · AC-1.1.5-01, 02, 06).
 *  1) gizli alanlar: ürün id'si ve açık revizyonun sürümü (boş = açık revizyon yok)
 *  2) oturum + ürün ekibi üyeliği (lib/auth)
 *  3) yayındaki değerler okunur; ürün `published` değilse kayıt yok
 *  4) gönderim seviyesi doğrulama (yayındaki ürün her zaman gönderilebilir durumda kalmalı). slug
 *     yayındaki değerle doldurulur, maturity çıkarılır: ikisi de revizyona girmez
 *  5) diffRevision: yalnızca değişen anahtarlar `changes`'e girer. Formda olmayan görseller,
 *     bağlantılar ve video açık taslaktaki öneriden taşınır (K-5): metin formu onları silmez
 *  6) save_product_revision: sürüme koşullu; koşul tutmazsa çakışma mesajı
 *
 * `changes` kayıtta tamamen değiştirilir: açık taslaktaki `images` (görsel bölümü · T-008), `links`
 * ve `video_url` (bağlantılar ekranı · T-009) düzenlenmiş değerlere taslaktaki öneri olarak girer;
 * fark onları aynen taşır, metin formu silmez.
 *
 * Açık revizyon yokken hiç değişiklik yoksa revizyon açılmaz. Açık taslak varken tüm değişiklikler
 * geri alındıysa boş `changes` kaydedilir (taslak açık kalır, gönderilemez).
 * Kullanıcı kimliği formdan alınmaz; fonksiyon oturumdaki kullanıcıyı (auth.uid()) kullanır.
 */
export async function saveRevision(
  _prev: RevisionActionState,
  formData: FormData,
): Promise<RevisionActionState> {
  const version = parseRevisionSaveVersion(formData);
  await requireUser(version.ok ? productPath(version.productId) : "/products");
  if (!version.ok) return { error: MESSAGES.invalidForm };
  const { productId, revisionUpdatedAt } = version;

  await requireProductMember(productId);

  const [published, open] = await Promise.all([
    getPublishedRevisionValues(productId),
    getOpenRevision(productId),
  ]);
  if (!published.ok) return { error: published.error };
  if (published.data.kind === "not_found") return { error: MESSAGES.notFound };
  const product = published.data.product;
  if (product.status !== "published") return { error: MESSAGES.notPublished };
  if (!open.ok) return { error: open.error };

  const options = await listProductFormOptions();
  if (!options.ok) return { error: options.error };

  // maturity formdan çıkarıldığı için "Yayında" kuralı burada uygulanmaz (setPublishedMaturity'de).
  const parsed = parseProductForSubmission(
    prepareRevisionFormData(formData, product.slug ?? ""),
    toAllowedCodes(options.data),
    { hasLiveEligibleLink: false },
  );
  if (!parsed.ok) {
    // slug formdan değil yayındaki değerden gelir; hatası kullanıcının düzeltebileceği bir şey değil.
    const fieldErrors = parsed.fieldErrors.slug
      ? { ...parsed.fieldErrors, slug: MESSAGES.publishedSlugInvalid }
      : parsed.fieldErrors;
    return { fieldErrors };
  }

  // Görsel, bağlantı ve video önerisi yalnızca formun bildiği taslaktan taşınır; sürüm tutmazsa
  // kayıt zaten çakışır.
  const draft = open.data?.status === "draft" ? open.data : null;
  const { changes, changed_fields } = diffRevision(
    product.values,
    toRevisionValues(parsed.data, {
      images: currentRevisionImages(product.values.images, draft?.changes),
      links: currentRevisionLinks(product.values.links, draft?.changes),
      video_url: currentRevisionVideo(product.values.video_url, draft?.changes),
    }),
  );
  if (revisionUpdatedAt === null && changed_fields.length === 0) {
    return { error: MESSAGES.noChanges };
  }

  const supabase = await createClient();
  const result = await saveProductRevision(supabase, productId, revisionUpdatedAt, changes);
  if (result.ok) {
    // "İncelemeye Gönder" kayıtlı değişiklik varsa açılır.
    return { success: true, revision: result.data, hasChanges: changed_fields.length > 0 };
  }
  // 23505: aynı anda başka bir açık revizyon oluştu (ürün başına tek açık revizyon) → çakışma.
  if (result.kind === "conflict" || result.error.code === "23505") {
    return { error: MESSAGES.saveConflict };
  }
  // T-001: önerilen sprint başlamamış ya da yok (23514 · divizyon-veri #189).
  if (sprintViolation(result.error) === "invalid") {
    return { fieldErrors: { sprint_id: SPRINT_INVALID_ERROR } };
  }
  // 22023: gönderilen değerlerden biri DB kuralına uymadı (ör. taşınan görsel dosyası bulunamadı).
  if (result.error.code === "22023") return { error: invalidSaveMessage(changes) };
  log("saveRevision · save_product_revision", result.error);
  return { error: MESSAGES.saveFailed };
}

/**
 * Taslak revizyonu incelemeye gönderir (draft → pending · AC-1.1.5-03).
 * Önce açık revizyon okunur: formdaki revizyon ürünün açık taslağı olmalı ve en az bir değişiklik
 * içermeli. Gönderim revizyonun sürümüne koşulludur.
 *
 * Bağlantılar değiştiyse (AC-1.2.2-01, 06 · B-15): önerilen listede en az 1 Canlı Demo, App Store ya
 * da Play Store bağlantısı olmalı ve bunlardan en az birine sunucudan erişilebilmeli. Kontrol
 * sonucu saklanmaz (revizyon bağlantısı canlı tabloda değil); onayda Program Ekibi kanıtı yeniden
 * kontrol eder. Bağlantılar değişmediyse yayındaki bağlantılar geçerlidir, kontrol yapılmaz.
 */
export async function submitRevision(
  _prev: RevisionActionState,
  formData: FormData,
): Promise<RevisionActionState> {
  const ref = parseRevisionRef(formData, { requireUpdatedAt: true });
  await requireUser(ref.ok ? productPath(ref.productId) : "/products");
  if (!ref.ok || !ref.revisionUpdatedAt) return { error: MESSAGES.invalidForm };

  await requireProductMember(ref.productId);

  // Kayıttaki gibi: ürün yayında değilse revizyon gönderilmez (DB fonksiyonu da denetler).
  const [notPublished, open] = await Promise.all([
    checkPublished(ref.productId),
    getOpenRevision(ref.productId),
  ]);
  if (notPublished) return { error: notPublished };
  if (!open.ok) return { error: open.error };
  const revision = open.data;
  if (!revision || revision.id !== ref.revisionId || revision.status !== "draft") {
    return { error: MESSAGES.submitConflict };
  }
  if (revision.changed_fields.length === 0) return { error: MESSAGES.nothingToSubmit };
  // Görsel önerisi tam olmalı (AC-1.2.1-01, -07): 1 kapak, 2–8 galeri. DB de denetler (22023).
  const images = revision.changes.images;
  if (images && checkImagesComplete(images).length > 0) {
    return { error: MESSAGES.imagesIncomplete };
  }

  const links = revision.changes.links;
  if (links) {
    const linkError = await checkProposedLinks(links);
    if (linkError) return { error: linkError };
  }

  const supabase = await createClient();
  const result = await submitProductRevision(supabase, {
    id: ref.revisionId,
    updated_at: ref.revisionUpdatedAt,
  });
  if (result.ok) {
    refresh(); // sayfa incelemede görünümüne geçer
    return { success: true, revision: result.data, hasChanges: true };
  }
  if (result.kind === "conflict") return { error: MESSAGES.submitConflict };
  // T-001: kaynak "Sprint case" iken sprint boş ya da sprint artık geçerli değil (23514).
  const sprint = sprintViolation(result.error);
  if (sprint === "required") return { error: SPRINT_REQUIRED_ERROR };
  if (sprint === "invalid") return { error: SPRINT_INVALID_ERROR };
  if (result.error.code === "22023") return { error: invalidSubmitMessage(revision.changes) };
  log("submitRevision · submit_product_revision", result.error);
  return { error: MESSAGES.submitFailed };
}

/**
 * İncelemedeki revizyonu geri çeker (pending → withdrawn, son durum). Geri çekilen revizyonun
 * değişiklikleri taşınmaz; sonraki revizyon yayındaki değerlerle başlar. Aynı anda Program Ekibi
 * karar verdiyse çakışma mesajı döner. Taslak revizyonu atma yoktur (taslak açık kalır).
 */
export async function withdrawRevision(_prev: FormState, formData: FormData): Promise<FormState> {
  const ref = parseRevisionRef(formData, { requireUpdatedAt: false });
  await requireUser(ref.ok ? productPath(ref.productId) : "/products");
  if (!ref.ok) return { error: MESSAGES.invalidForm };

  await requireProductMember(ref.productId);

  // Ürün yayında olmalı (kayıttaki gibi). Revizyon bu ürüne ait ve incelemede olmalı; değilse
  // karar verilmiş ya da zaten geri çekilmiştir.
  const [notPublished, open] = await Promise.all([
    checkPublished(ref.productId),
    getOpenRevision(ref.productId),
  ]);
  if (notPublished) return { error: notPublished };
  if (!open.ok) return { error: open.error };
  if (open.data?.id !== ref.revisionId || open.data.status !== "pending") {
    return { error: MESSAGES.withdrawConflict };
  }

  const supabase = await createClient();
  const result = await withdrawProductRevision(supabase, ref.revisionId);
  if (result.ok) {
    refresh(); // form yayındaki değerlerle yeniden açılır
    return { success: true };
  }
  if (result.kind === "conflict") return { error: MESSAGES.withdrawConflict };
  log("withdrawRevision · withdraw_product_revision", result.error);
  return { error: MESSAGES.withdrawFailed };
}

/**
 * Yayındaki ürünün olgunluk seviyesi: incelemesiz, anında yansır (US-1.4.1). Sabit liste
 * `maturity_levels`'tan; "Yayında" yalnızca üründe canlı demo, App Store ya da Google Play
 * bağlantısı varsa (AC-1.4.1-02); Yeni Medya ve Animasyon'da yayındaki geçerli tanıtım videosu da
 * yeter (T-157, birim yayındaki kategoriden). Boş seçim seviyeyi kaldırır (olgunluk isteğe bağlı). Revizyona girmez.
 * Ürünün `updated_at`'ine koşullu (Ö-2, Tech Lead): başka biri ürünü daha yeni kaydettiyse üzerine
 * yazılmaz, çakışma mesajı döner. Başarıda ürünün yeni `updated_at`'i döner; form onu taşır.
 */
export async function setPublishedMaturity(
  _prev: MaturityActionState,
  formData: FormData,
): Promise<MaturityActionState> {
  const version = parseMaturityVersion(formData);
  await requireUser(version.productId ? productPath(version.productId) : "/products");
  if (!version.ok) return { error: MESSAGES.invalidForm };
  const { productId, productUpdatedAt } = version;

  await requireProductMember(productId);

  const published = await getPublishedRevisionValues(productId);
  if (!published.ok) return { error: published.error };
  if (published.data.kind === "not_found") return { error: MESSAGES.notFound };
  if (published.data.product.status !== "published") return { error: MESSAGES.notPublished };

  // Olgunluk isteğe bağlıdır: boş seçim seviyeyi kaldırır (null).
  const rawMaturity = formData.get("maturity");
  const maturity = (typeof rawMaturity === "string" ? rawMaturity.trim() : "") || null;

  if (maturity !== null) {
    const options = await listProductFormOptions();
    if (!options.ok) return { error: options.error };
    if (!toAllowedCodes(options.data).maturity.includes(maturity)) {
      return { fieldErrors: { maturity: MESSAGES.maturityInvalid } };
    }

    const links = await hasLiveEligibleLink(productId);
    if (!links.ok) return { error: links.error };
    const { category, video_url } = published.data.product.values;
    const unit = unitForCategory(toAllowedCodes(options.data), category);
    const context = {
      hasLiveEligibleLink: links.data,
      hasValidVideo: video_url !== null && parseVideoUrl(video_url) !== null,
      unit,
    };
    if (!isMaturityAllowed(maturity, context)) {
      return { fieldErrors: { maturity: maturityLiveLockedError(unit) } };
    }
  }

  const supabase = await createClient();
  const result = await setProductMaturity(supabase, productId, maturity, productUpdatedAt);
  if (result.ok) {
    expireShowcaseProducts({ id: productId });
    refresh(); // vitrin ve ekran yeni seviyeyi göstersin
    return { success: true, updatedAt: result.data };
  }
  if (result.kind === "conflict") return { error: MESSAGES.maturityConflict };
  // 23514: uygun bağlantı yokken "Yayında" (ön kontrolden sonra bağlantı kaldırıldıysa).
  if (result.error?.code === "23514") {
    return { fieldErrors: { maturity: MATURITY_LIVE_LOCKED_ERROR } };
  }
  log("setPublishedMaturity · set_product_maturity", result.error);
  return { error: MESSAGES.maturityFailed };
}

/**
 * Kayıtta DB 22023 döndüğünde mesaj: hangi önerinin geçersiz olduğu kodda yazmaz, `changes`'teki
 * anahtarlardan çıkarılır. Görsel ya da bağlantı/video önerisi tek başınaysa ona özgü mesaj.
 */
function invalidSaveMessage(changes: RevisionChanges): string {
  const images = Object.hasOwn(changes, "images");
  const links = Object.hasOwn(changes, "links") || Object.hasOwn(changes, "video_url");
  if (images && !links) return MESSAGES.imagesInvalid;
  if (links && !images) return MESSAGES.linksInvalid;
  return MESSAGES.saveInvalid;
}

/**
 * Gönderimde DB 22023: görsel listesi tam değil (1 kapak, 2–8 galeri) ya da önerilen bağlantılarda
 * demo/mağaza yok (divizyon-veri #193). Uygulama ikisini de önceden denetler; bu yalnızca yarışta olur.
 */
function invalidSubmitMessage(changes: RevisionChanges): string {
  const images = Object.hasOwn(changes, "images");
  const links = Object.hasOwn(changes, "links");
  if (images && !links) return MESSAGES.imagesIncomplete;
  if (links && !images) return MESSAGES.linksMissing;
  return MESSAGES.submitInvalid;
}

/**
 * Önerilen bağlantılar gönderilebilir mi? Demo/mağaza bağlantısı yoksa ya da hiçbirine
 * erişilemiyorsa kullanıcı mesajı, uygunsa `null`. Kontroller paralel, her biri en fazla 10 sn.
 */
async function checkProposedLinks(
  links: Parameters<typeof checkedRevisionLinks>[0],
): Promise<string | null> {
  const checked = checkedRevisionLinks(links);
  if (checked.length === 0) return MESSAGES.linksMissing;
  const statuses = await Promise.all(
    checked.map((link) => checkLink(link.link_type as Parameters<typeof checkLink>[0], link.url)),
  );
  return statuses.includes("ok") ? null : MESSAGES.linksFailed;
}

/** Ürün bulunamadı ya da yayında değilse kullanıcı mesajı, yayındaysa `null`. */
async function checkPublished(productId: string): Promise<string | null> {
  const published = await getPublishedRevisionValues(productId);
  if (!published.ok) return published.error;
  if (published.data.kind === "not_found") return MESSAGES.notFound;
  if (published.data.product.status !== "published") return MESSAGES.notPublished;
  return null;
}

function log(where: string, error: PostgrestError | null) {
  console.error(`[product-submission] ${where}:`, error?.message ?? "bilinmeyen hata");
}
