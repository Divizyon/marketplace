"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { requireProductCreator, requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { hasLiveEligibleLink, listProductFormOptions } from "./queries";
import { createDraftProduct, updateDraftProduct, type DraftProductResult } from "./rpc";
import {
  parseDraftVersion,
  parseProductDraft,
  SLUG_TAKEN_ERROR,
  TECHNOLOGIES_LIMIT_ERROR,
  toAllowedCodes,
} from "./schemas";
import type { DraftVersion, SaveDraftState } from "./types";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const SAVE_DRAFT_MESSAGES = {
  invalidVersion: "Form bilgisi geçersiz. Sayfayı yenileyip tekrar deneyin.",
  conflict:
    "Bu ürün başka bir yerde daha yeni kaydedilmiş ya da artık düzenlenebilir durumda değil. Üzerine yazılmadı; sayfayı yenileyip değişikliklerinizi tekrar uygulayın.",
  failed: "Taslak şu an kaydedilemedi. Lütfen tekrar deneyin.",
} as const;

/**
 * "Taslak Kaydet" (US-1.1.1 · AC-1.1.1-06, 08). Yazma kalıbı: features/auth/actions.ts.
 *  1) oturum + yetki (lib/auth): yeni ürünse oluşturma yetkisi, varsa ürün ekibi üyeliği
 *  2) taslak seviyesi doğrulama (AC-1.1.1-05): zorunluluk aranmaz. "Yayında" olgunluk kuralı
 *     (AC-1.4.1-02) için yeni üründe bağlantı olamaz (false), mevcut üründe product_links okunur
 *  3) yeni ürün → create_draft_product(p_id): form ilk açılışta sunucuda üretilen id ile gider;
 *     yanıt kaybolup tekrar basılırsa aynı ürün döner (mükerrer kayıt olmaz)
 *     mevcut ürün → update_draft_product: alanlar ve etiketler tek çağrıda, koşul (draft ya da
 *     unpublished · AC-2.5.2-01, silinmemiş, sürüm, üyelik) tutmazsa null → "başka yerde daha
 *     yeni kaydedilmiş". Durum burada ayrıca denetlenmez; koşul fonksiyonun içindedir.
 *  4) slug çakışması slug alanına, teknoloji etiketi sınırı ihlali (23514) teknoloji alanına hata
 *     olarak döner; diğer 23514'ler genel kayıt hatasıdır
 *
 * Sürüm (`updated_at`) yalnızca fonksiyonların dönüşünden gelir, burada üretilmez.
 * Kullanıcı kimliği formdan alınmaz; fonksiyonlar oturumdaki kullanıcıyı (auth.uid()) kullanır.
 * "Taslak Kaydet" işlem kaydına yazılmaz (yalnızca oluşturma, fonksiyonun içinde).
 */
export async function saveDraft(
  _prev: SaveDraftState,
  formData: FormData,
): Promise<SaveDraftState> {
  const version = parseDraftVersion(formData);
  // Oturum düşmüşse giriş sonrası ürünün düzenleme sayfasına dönülür (id UUID doğrulamasından geçmiştir).
  await requireUser(
    version.ok && version.current ? `/products/${version.current.id}` : "/products/new",
  );

  if (!version.ok) return { error: SAVE_DRAFT_MESSAGES.invalidVersion };
  const { id, current } = version;

  if (current) await requireProductMember(current.id);
  else await requireProductCreator();

  // Sabit liste kontrolü sunucuda, veritabanındaki seçeneklere göre yapılır (ekran atlansa da).
  const options = await listProductFormOptions();
  if (!options.ok) return keep(current, { error: options.error });

  // Yeni ürünün henüz bağlantısı olamaz; mevcut üründe bağlantı sonradan kalkmış olabilir.
  let hasLink = false;
  if (current) {
    const links = await hasLiveEligibleLink(current.id);
    if (!links.ok) return keep(current, { error: links.error });
    hasLink = links.data;
  }

  const parsed = parseProductDraft(formData, toAllowedCodes(options.data), {
    hasLiveEligibleLink: hasLink,
  });
  if (!parsed.ok) return keep(current, { fieldErrors: parsed.fieldErrors });

  const supabase = await createClient();
  const result = current
    ? await updateDraftProduct(supabase, current, parsed.data)
    : await createDraftProduct(supabase, id, parsed.data);
  return toState(result, current);
}

/** Mevcut taslak bilgisi her yanıtta geri döner: hata sonrası tekrar kaydetmek yeni ürün açmaz. */
function keep(current: DraftVersion | null, state: SaveDraftState): SaveDraftState {
  return current ? { product: current, ...state } : state;
}

function toState(result: DraftProductResult, current: DraftVersion | null): SaveDraftState {
  const where = current ? "update_draft_product" : "create_draft_product";

  if (result.ok) return { success: true, product: result.data };
  if (result.kind === "conflict") return keep(current, { error: SAVE_DRAFT_MESSAGES.conflict });
  if (isSlugConflict(result.error))
    return keep(current, { fieldErrors: { slug: SLUG_TAKEN_ERROR } });
  // Veritabanı 5'ten fazla etikette check_violation döner; iç hata metni kullanıcıya gösterilmez.
  if (isTechnologiesLimitViolation(result.error)) {
    log(where, result.error);
    return keep(current, { fieldErrors: { technologies: TECHNOLOGIES_LIMIT_ERROR } });
  }
  log(where, result.error);
  return keep(current, { error: SAVE_DRAFT_MESSAGES.failed });
}

/**
 * Slug benzersizlik ihlali (AC-1.1.1-06). VARSAYIM: Postgres unique ihlali `23505` döner ve kısıt
 * adı (ör. products_slug_key) ya da ayrıntı ("Key (slug)=…") "slug" içerir. Kısıt adına bağlı kalınmaz.
 */
function isSlugConflict(error: Pick<PostgrestError, "code" | "message" | "details"> | null) {
  if (error?.code !== "23505") return false;
  return [error.message, error.details].some((text) => text?.includes("slug"));
}

/**
 * Teknoloji etiketi sınırı ihlali. Kaynak: check_product_limits tetikleyicisi (Tech Lead, 5 Ara);
 * adlı kısıt yoktur, tetikleyici 23514'ü "bir üründe en fazla 5 teknoloji etiketi olabilir"
 * mesajıyla fırlatır. Diğer 23514'ler genel kayıt hatasına düşer.
 */
function isTechnologiesLimitViolation(error: Pick<PostgrestError, "code" | "message"> | null) {
  if (error?.code !== "23514") return false;
  return (error.message ?? "").toLocaleLowerCase("tr-TR").includes("teknoloji");
}

function log(where: string, error: PostgrestError | null) {
  console.error(`[product-submission] saveDraft · ${where}:`, error?.message ?? "bilinmeyen hata");
}
