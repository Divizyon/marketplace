"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { checkLink } from "@/shared/link-check/link-check";
import { listLinkTypeOptions, listProductLinks } from "./links-queries";
import { recordLinkCheck, saveProductLinks as saveProductLinksRpc } from "./links-rpc";
import {
  isCheckedLinkType,
  LINK_REVISION_VERSION_FIELDS,
  LINK_VERSION_FIELDS,
  parseProductLinks,
} from "./links-schemas";
import type {
  CheckedLinkType,
  LinkCheckResult,
  SaveLinksRevisionState,
  SaveLinksState,
} from "./links-types";
import { checkedRevisionLinks, currentRevisionLinks, toRevisionLinkViews } from "./revision-links";
import { loadRevisionLinksContext, saveRevisionLinks } from "./revision-links-save";
import { getOpenRevision, getPublishedRevisionValues } from "./revision-queries";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; sabitler bu yüzden yerel.
const MESSAGES = {
  invalidVersion: "Form bilgisi geçersiz. Sayfayı yenileyip tekrar deneyin.",
  conflict:
    "Bu ürün başka bir yerde daha yeni kaydedilmiş ya da artık düzenlenebilir durumda değil. Üzerine yazılmadı; sayfayı yenileyip değişikliklerinizi tekrar uygulayın.",
  saveFailed: "Bağlantılar şu an kaydedilemedi. Lütfen tekrar deneyin.",
  invalidProduct: "Ürün bilgisi geçersiz. Sayfayı yenileyip tekrar deneyin.",
  checkFailed: "Bağlantı kontrolü şu an kaydedilemedi. Lütfen tekrar deneyin.",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * "Bağlantıları kaydet" (US-1.2.2 · AC-1.2.2-01, 02, 04, 06).
 *  1) gizli alanlardan ürün kimliği ve sürümü; geçersizse kayıt yok
 *  2) oturum + ürün ekibi üyeliği (lib/auth)
 *  3) doğrulama: türler `link_types`'tan, her türden en fazla 1, başlık + https adres zorunlu,
 *     video yalnızca YouTube/Loom/Vimeo (ekran atlansa da geçersiz kayıt yazılmaz)
 *  4) save_product_links: bağlantılar ve video tek çağrıda, sürüme ve duruma koşullu (draft ya da
 *     unpublished). Koşul tutmazsa "başka yerde daha yeni kaydedilmiş" (yayındaki ürün buraya
 *     gelmez: ekran revizyon notunu gösterir · AC-1.2.2-06)
 *
 * Kayıt erişilebilirlik kontrolünü beklemez (B-15); istemci başarılı kayıttan sonra
 * `checkProductLinks`'i çağırır. Kullanıcı kimliği formdan alınmaz (fonksiyon auth.uid() kullanır).
 */
export async function saveProductLinks(formData: FormData): Promise<SaveLinksState> {
  const id = readField(formData, LINK_VERSION_FIELDS.id);
  const updatedAt = readField(formData, LINK_VERSION_FIELDS.updatedAt);
  if (!UUID.test(id) || Number.isNaN(Date.parse(updatedAt))) {
    return { error: MESSAGES.invalidVersion };
  }

  await requireUser(`/products/${id}/links`);
  await requireProductMember(id);

  const options = await listLinkTypeOptions();
  if (!options.ok) return { error: options.error };

  const parsed = parseProductLinks(
    formData,
    options.data.map((o) => o.value),
  );
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const result = await saveProductLinksRpc(supabase, { id, updated_at: updatedAt }, parsed.data);
  if (!result.ok) {
    if (result.kind === "conflict") return { error: MESSAGES.conflict };
    log("saveProductLinks · save_product_links", result.error);
    return { error: MESSAGES.saveFailed };
  }

  // Kaydedilen hali (adresi değişen bağlantının kontrol sonucu boşalmış olarak) geri okunur.
  const links = await listProductLinks(id);
  return {
    success: true,
    updated_at: result.updated_at,
    ...(links.ok ? { links: links.data } : {}),
  };
}

/**
 * Erişilebilirlik kontrolü (AC-1.2.2-03 · B-15). Kayıttan sonra ve "Tekrar kontrol et" ile çağrılır.
 * Yalnızca Canlı Demo, App Store ve Play Store bağlantıları kontrol edilir; her biri en fazla 10 sn,
 * hepsi paralel. Sonuç (`ok` | `failed`) ve `checked_at` record_link_check ile yazılır.
 * Kontrol sürerken bağlantının adresi değiştiyse sonuç yazılmaz ve dönmez.
 *
 * Adresler formdan değil, veritabanındaki kayıttan okunur: istemci istediği adrese istek attıramaz.
 */
export async function checkProductLinks(productId: string): Promise<Result<LinkCheckResult[]>> {
  if (typeof productId !== "string" || !UUID.test(productId)) return fail(MESSAGES.invalidProduct);

  await requireUser(`/products/${productId}/links`);
  await requireProductMember(productId);

  const links = await listProductLinks(productId);
  if (!links.ok) return links;

  const checked = links.data.filter((link): link is typeof link & { link_type: CheckedLinkType } =>
    isCheckedLinkType(link.link_type),
  );
  const statuses = await Promise.all(checked.map((link) => checkLink(link.link_type, link.url)));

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

  const results: LinkCheckResult[] = [];
  let failedToRecord = false;
  recorded.forEach((result, i) => {
    if (result.ok) {
      results.push({
        link_type: checked[i].link_type,
        check_status: statuses[i],
        checked_at: result.checked_at,
      });
    } else if (result.kind === "rpc") {
      failedToRecord = true;
      log("checkProductLinks · record_link_check", result.error);
    }
  });
  if (failedToRecord) return fail(MESSAGES.checkFailed);
  return ok(results);
}

/**
 * Yayındaki üründe "Bağlantıları kaydet" (T-009 · AC-1.2.2-06 · US-1.1.5): bağlantılar ve video
 * canlı tabloya değil, taslak revizyonun `changes.links` / `changes.video_url`'ine yazılır; vitrin
 * onaya kadar yayındaki bağlantıları gösterir. İncelemeye gönderim ürün sayfasındaki
 * "İncelemeye Gönder" ile yapılır (submitRevision, bağlantıları yeniden kontrol eder).
 *  1) gizli alanlar: ürün id'si ve açık taslağın sürümü (boş = açık revizyon yok)
 *  2) oturum + ürün ekibi üyeliği (lib/auth)
 *  3) doğrulama: taslak ürünle aynı kurallar (parseProductLinks)
 *  4) ürün yayında, revizyon incelemede değil, istemcinin bildiği sürüm güncel
 *  5) save_product_revision: diğer anahtarlar korunur; sürüme koşullu
 */
export async function saveProductLinksRevision(
  formData: FormData,
): Promise<SaveLinksRevisionState> {
  const id = readField(formData, LINK_REVISION_VERSION_FIELDS.id);
  const rawVersion = readField(formData, LINK_REVISION_VERSION_FIELDS.revisionUpdatedAt);
  const revisionUpdatedAt = rawVersion || null;
  if (
    !UUID.test(id) ||
    (revisionUpdatedAt !== null && Number.isNaN(Date.parse(revisionUpdatedAt)))
  ) {
    return { error: MESSAGES.invalidVersion };
  }

  await requireUser(`/products/${id}/links`);
  await requireProductMember(id);

  const options = await listLinkTypeOptions();
  if (!options.ok) return { error: options.error };

  const parsed = parseProductLinks(
    formData,
    options.data.map((o) => o.value),
  );
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };

  const context = await loadRevisionLinksContext(id, revisionUpdatedAt);
  if (!context.ok) return { error: context.error };

  const supabase = await createClient();
  const saved = await saveRevisionLinks(supabase, context.data, parsed.data);
  if (!saved.ok) return { error: saved.error };

  // Kontrol sonucu yalnızca yayındaki (aynı adresli) bağlantıda var; ekran onu gösterir.
  const live = await listProductLinks(id);
  return {
    success: true,
    revision_updated_at: saved.revision.updated_at,
    hasChanges: saved.revision.hasChanges,
    links: toRevisionLinkViews(saved.links, live.ok ? live.data : []),
  };
}

/**
 * Yayındaki üründe önerilen bağlantıların erişilebilirlik kontrolü (AC-1.2.2-03 · B-15). Adresler
 * formdan değil, açık taslağın kayıtlı önerisinden (yoksa yayındaki listeden) okunur. Sonuç
 * SAKLANMAZ: önerilen bağlantı canlı tabloda değildir; gönderimde ve onayda yeniden kontrol edilir.
 * `checked_at` kontrolün yapıldığı an (sunucu saati).
 */
export async function checkRevisionLinks(productId: string): Promise<Result<LinkCheckResult[]>> {
  if (typeof productId !== "string" || !UUID.test(productId)) return fail(MESSAGES.invalidProduct);

  await requireUser(`/products/${productId}/links`);
  await requireProductMember(productId);

  const [published, open] = await Promise.all([
    getPublishedRevisionValues(productId),
    getOpenRevision(productId),
  ]);
  if (!published.ok) return fail(published.error);
  if (published.data.kind === "not_found") return fail(MESSAGES.invalidProduct);
  if (!open.ok) return fail(open.error);

  const proposed = checkedRevisionLinks(
    currentRevisionLinks(published.data.product.values.links, open.data?.changes),
  ).filter((link): link is typeof link & { link_type: CheckedLinkType } =>
    isCheckedLinkType(link.link_type),
  );
  const statuses = await Promise.all(proposed.map((link) => checkLink(link.link_type, link.url)));
  const checkedAt = new Date().toISOString();
  return ok(
    proposed.map((link, i) => ({
      link_type: link.link_type,
      check_status: statuses[i],
      checked_at: checkedAt,
    })),
  );
}

function readField(formData: FormData, name: string): string {
  const raw = formData.get(name);
  return typeof raw === "string" ? raw.trim() : "";
}

function log(where: string, error: PostgrestError | null) {
  console.error(`[product-submission] ${where}:`, error?.message ?? "bilinmeyen hata");
}
