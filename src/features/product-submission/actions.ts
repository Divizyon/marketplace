"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import {
  hasPermissionHint,
  PRODUCT_CREATOR_REQUIRED,
  requireProductCreator,
  requireProductMember,
} from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getEditMode } from "./edit-rules";
import {
  getProductForEdit,
  getProductPlatforms,
  getProductTechnologies,
  getProductVideoUrl,
  hasLiveEligibleLink,
  listProductFormOptions,
} from "./queries";
import { parseVideoUrl } from "./links-schemas";
import { createDraftProduct, updateDraftProduct, type DraftProductResult } from "./rpc";
import {
  parseDraftVersion,
  parseProductDraft,
  SLUG_TAKEN_ERROR,
  SPRINT_INVALID_ERROR,
  sprintViolation,
  TECHNOLOGIES_LIMIT_ERROR,
  toAllowedCodes,
} from "./schemas";
import type { DraftVersion, ProductDraft, SaveDraftState } from "./types";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const SAVE_DRAFT_MESSAGES = {
  session_expired: "Oturumunuz sona erdi, değişiklikleriniz kaydedilemedi",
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
 *  4) slug çakışması slug alanına, teknoloji etiketi sınırı ihlali (23514) teknoloji alanına,
 *     başlamamış/olmayan sprint (23514 · T-001) sprint alanına hata olarak döner; diğer 23514'ler
 *     genel kayıt hatasıdır
 *
 * Sürüm (`updated_at`) yalnızca fonksiyonların dönüşünden gelir, burada üretilmez.
 * Kullanıcı kimliği formdan alınmaz; fonksiyonlar oturumdaki kullanıcıyı (auth.uid()) kullanır.
 * "Taslak Kaydet" işlem kaydına yazılmaz (yalnızca oluşturma, fonksiyonun içinde).
 */
export async function saveDraft(
  _prev: SaveDraftState,
  formData: FormData,
): Promise<SaveDraftState> {
  if (!(await getSessionUser())) {
    return { kind: "session_expired", error: SAVE_DRAFT_MESSAGES.session_expired };
  }
  const version = parseDraftVersion(formData);
  if (!version.ok) return { error: SAVE_DRAFT_MESSAGES.invalidVersion };
  const { id, current } = version;

  if (current) await requireProductMember(current.id);
  else if (!(await ensureProductCreator())) return { error: PRODUCT_CREATOR_REQUIRED };

  // Sabit liste kontrolü sunucuda, veritabanındaki seçeneklere göre yapılır (ekran atlansa da).
  const options = await listProductFormOptions();
  if (!options.ok) return keep(current, { error: options.error });

  // Yeni ürünün henüz bağlantısı olamaz; mevcut üründe bağlantı sonradan kalkmış olabilir.
  // Kayıtlı video Yeni Medya ve Animasyon'da "Yayında"yı açar (T-157); birim formdaki kategoriden.
  let hasLink = false;
  let hasValidVideo = false;
  if (current) {
    const [links, video] = await Promise.all([
      hasLiveEligibleLink(current.id),
      getProductVideoUrl(current.id),
    ]);
    if (!links.ok) return keep(current, { error: links.error });
    if (!video.ok) return keep(current, { error: video.error });
    hasLink = links.data;
    hasValidVideo = video.data !== null && parseVideoUrl(video.data) !== null;
  }

  const parsed = parseProductDraft(formData, toAllowedCodes(options.data), {
    hasLiveEligibleLink: hasLink,
    hasValidVideo,
  });
  if (!parsed.ok) return keep(current, { fieldErrors: parsed.fieldErrors });

  const supabase = await createClient();
  const result = current
    ? await updateDraftProduct(supabase, current, parsed.data)
    : await createDraftProduct(supabase, id, parsed.data);

  if (!result.ok && result.kind === "conflict") {
    const server = await read_draft_version(id);
    if (server.kind === "editable" && server.draft.version.updated_at !== current?.updated_at) {
      return keep(current, changed_draft(server.draft));
    }
    if (server.kind === "locked") {
      return keep(current, {
        error: "Bu ürün artık düzenlenebilir durumda değil. Üzerine yazılmadı.",
      });
    }
  }
  if (result.ok && !current) {
    // Aynı id ile yinelenen create, gönderilen alanları yeniden yazmadan eski kaydı döndürebilir.
    const server = await read_draft_version(result.data.id);
    if (server.kind !== "editable") return { error: SAVE_DRAFT_MESSAGES.failed };
    if (
      server.draft.version.updated_at !== result.data.updated_at ||
      !same_draft_values(parsed.data, server.draft.values)
    ) {
      return changed_draft(server.draft);
    }
  }
  return toState(result, current);
}

/**
 * Yerel yönlendirme kaydının hedefi hâlâ düzenlenebilir bir taslak mı? "gone": bulunamıyor, erişim
 * yok ya da durumu düzenlemeye kapalı; istemci kaydı silip boş formla devam eder. "unknown": karar
 * verilemedi (okuma hatası, oturum yok); istemci eskisi gibi yönlendirir, düzenleme ekranı karar verir.
 */
export async function checkDraftTarget(id: string): Promise<"editable" | "gone" | "unknown"> {
  if (!(await getSessionUser())) return "unknown";
  const lookup = await getProductForEdit(id);
  if (!lookup.ok) return "unknown";
  if (lookup.data.kind !== "found") return "gone";
  return getEditMode(lookup.data.product.status) === "open" ? "editable" : "gone";
}

type ServerDraft = NonNullable<SaveDraftState["server_draft"]>;

async function read_draft_version(
  id: string,
): Promise<{ kind: "editable"; draft: ServerDraft } | { kind: "locked" | "unavailable" }> {
  const lookup = await getProductForEdit(id);
  if (!lookup.ok || lookup.data.kind !== "found") return { kind: "unavailable" };
  const { product } = lookup.data;
  if (getEditMode(product.status) !== "open") return { kind: "locked" };

  const [technologies, platforms] = await Promise.all([
    getProductTechnologies(id),
    getProductPlatforms(id, product.platform),
  ]);
  if (!technologies.ok || !platforms.ok) return { kind: "unavailable" };
  const checked = await getProductForEdit(id);
  if (
    !checked.ok ||
    checked.data.kind !== "found" ||
    checked.data.product.updated_at !== product.updated_at
  ) {
    return { kind: "unavailable" };
  }
  return {
    kind: "editable",
    draft: {
      version: { id: product.id, updated_at: product.updated_at },
      values: {
        name: product.name,
        summary: product.summary,
        description: product.description,
        category: product.category,
        platforms: platforms.data,
        source: product.source,
        sprint_id: product.sprint_id,
        slug: product.slug,
        partner_id: product.partner_id,
        maturity: product.maturity,
        support_email: product.support_email,
        technologies: technologies.data,
      },
    },
  };
}

function changed_draft(server_draft: ServerDraft): SaveDraftState {
  return {
    error: "Bu ürün başka bir yerde daha yeni kaydedilmiş. Üzerine yazılmadı.",
    server_draft,
  };
}

function same_draft_values(submitted: ProductDraft, saved: ProductDraft) {
  const { technologies, platforms, ...text } = submitted;
  return (
    (Object.keys(text) as (keyof typeof text)[]).every((field) => text[field] === saved[field]) &&
    same_codes(technologies, saved.technologies) &&
    same_codes(platforms, saved.platforms)
  );
}

// Sıra önemsiz: sunucu etiketleri farklı sırayla okuyabilir.
function same_codes(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((code) => b.includes(code));
}

/** Mevcut taslak bilgisi her yanıtta geri döner: hata sonrası tekrar kaydetmek yeni ürün açmaz. */
/**
 * AC-1.1.1-09: çekirdek katılımcı listesinde olmayan kişi formda anlaşılır mesaj görür (çökme yok).
 * Yalnız yetki reddi yakalanır; yönlendirme ve sorgu hatası olduğu gibi fırlar.
 */
async function ensureProductCreator(): Promise<boolean> {
  try {
    await requireProductCreator();
    return true;
  } catch (e) {
    if (e instanceof Error && e.message === PRODUCT_CREATOR_REQUIRED) return false;
    throw e;
  }
}

function keep(current: DraftVersion | null, state: SaveDraftState): SaveDraftState {
  return current ? { product: current, ...state } : state;
}

function toState(result: DraftProductResult, current: DraftVersion | null): SaveDraftState {
  const where = current ? "update_draft_product" : "create_draft_product";

  if (result.ok) return { success: true, product: result.data };
  if (result.kind === "conflict") return keep(current, { error: SAVE_DRAFT_MESSAGES.conflict });
  // Sprint başlamamış ya da yok (23514 · T-001): sayfa açıkken liste değişmiş olabilir.
  if (sprintViolation(result.error) === "invalid")
    return keep(current, { fieldErrors: { sprint_id: SPRINT_INVALID_ERROR } });
  // Sayfa açıkken listeden çıkarılan kişi: create_draft_product 42501 + core_participant_required.
  if (hasPermissionHint(result.error, "core_participant_required"))
    return keep(current, { error: PRODUCT_CREATOR_REQUIRED });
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
