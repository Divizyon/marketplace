"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { checkLink } from "./link-check";
import { recordLinkCheck } from "./links-rpc";
import { isCheckedLinkType } from "./links-schemas";
import type { CheckedLinkType, LinkCheckStatus, LinkType, ProductLink } from "./links-types";
import {
  buildSubmissionChecklist,
  type ChecklistField,
  isSubmittable,
  SUBMISSION_VERSION_FIELDS,
  type SubmitProductState,
} from "./submission-checklist";
import { getSubmissionCandidate } from "./submission-queries";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const MESSAGES = {
  invalidForm: "Form bilgisi geçersiz. Sayfayı yenileyip tekrar deneyin.",
  notFound: "Ürün bulunamadı.",
  notDraft:
    "Ürün artık taslak değil; başka biri göndermiş ya da durumu değişmiş olabilir. Sayfayı yenileyip son durumu görün.",
  conflict:
    "Ürün başka bir yerde daha yeni kaydedilmiş. Gönderilmedi; sayfayı yenileyip son hâlini kontrol edin.",
  incomplete: "Ürün gönderilemedi: eksik ya da hatalı maddeler var. İşaretli maddeleri düzeltin.",
  // TODO(T-014): marketplace.submit_product henüz yok (divizyon-veri; Tech Lead'e soruldu, 7 Ara).
  // Fonksiyon dev'e gelip `npm run db:types` ile tipler üretilince geçiş ve Slack bildirimi
  // (submission-notify.ts, after() ile) buraya bağlanır.
  unavailable:
    "Kontroller tamam, ancak incelemeye gönderim henüz etkin değil. Gönderim veritabanı fonksiyonu eklenince açılacak.",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * "İncelemeye Gönder" (T-014 · AC-1.5.2-01…03). Sıra:
 *  1) gizli alanlar: ürün kimliği ve kayıtlı sürüm; geçersizse işlem yok
 *  2) oturum + ürün ekibi üyeliği (lib/auth)
 *  3) kayıtlı veri okunur: ürün taslak olmalı ve sürüm formdakiyle aynı olmalı (ekranda kaydedilmemiş
 *     ya da başka yerde değişmiş veri gönderilmez)
 *  4) Canlı Demo ve mağaza bağlantıları yeniden kontrol edilir ve sonuç kaydedilir (B-15:
 *     gönderim anında sunucu kontrolü yeniden yapar)
 *  5) kontrol listesi kayıtlı veriyle yeniden çalışır; eksik/hatalı madde varsa gönderilmez ve
 *     maddeler alan hatalarıyla döner (AC-1.5.2-02). Görsel kuralı da burada uygulanır (AC-1.2.1-05)
 *  6) durum geçişi: bekliyor (bkz. MESSAGES.unavailable)
 *
 * Kullanıcı kimliği formdan alınmaz. Form verisi yalnızca ürünü ve sürümü belirtir; kontrol edilen
 * her şey veritabanındaki kayıttan okunur.
 */
export async function submitProduct(
  _prev: SubmitProductState,
  formData: FormData,
): Promise<SubmitProductState> {
  const id = readField(formData, SUBMISSION_VERSION_FIELDS.id);
  const updatedAt = readField(formData, SUBMISSION_VERSION_FIELDS.updatedAt);
  const valid = UUID.test(id) && !Number.isNaN(Date.parse(updatedAt));
  await requireUser(valid ? `/products/${id}` : "/products");
  if (!valid) return { error: MESSAGES.invalidForm };

  await requireProductMember(id);

  const candidate = await getSubmissionCandidate(id);
  if (!candidate.ok) return { error: candidate.error };
  if (candidate.data.kind === "not_found") return { error: MESSAGES.notFound };
  const product = candidate.data.product;
  if (product.status !== "draft") return { error: MESSAGES.notDraft };
  if (Date.parse(product.updated_at) !== Date.parse(updatedAt)) return { error: MESSAGES.conflict };

  const links = await recheckLinks(id, product.links);
  const items = buildSubmissionChecklist({
    productId: id,
    fields: product.fields,
    links,
    images: product.images,
    imagesUploading: false,
    memberCount: product.memberCount,
  });

  if (!isSubmittable(items)) {
    const failed = items.filter((item) => item.state !== "done");
    const fieldErrors: Partial<Record<ChecklistField, string>> = {};
    for (const item of failed) {
      if (item.target.kind === "field" && item.message) {
        fieldErrors[item.target.field] = item.message;
      }
    }
    return {
      error: MESSAGES.incomplete,
      fieldErrors,
      failed: failed.map(({ id: itemId, label, message }) => ({ id: itemId, label, message })),
    };
  }

  return { error: MESSAGES.unavailable };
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

function readField(formData: FormData, name: string): string {
  const raw = formData.get(name);
  return typeof raw === "string" ? raw.trim() : "";
}

function log(where: string, error: PostgrestError | null) {
  console.error(`[product-submission] ${where}:`, error?.message ?? "bilinmeyen hata");
}
