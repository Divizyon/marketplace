"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { requireProductCreator, requireProductMember } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { listProductFormOptions } from "./queries";
import { createDraftProduct } from "./rpc";
import { parseDraftVersion, parseProductDraft, SLUG_TAKEN_ERROR, toAllowedCodes } from "./schemas";
import type { DraftVersion, ProductDraft, SaveDraftState } from "./types";

// "use server" dosyası yalnızca async fonksiyon dışa açabilir; mesajlar bu yüzden yerel.
const SAVE_DRAFT_MESSAGES = {
  invalidVersion: "Form bilgisi geçersiz. Sayfayı yenileyip tekrar deneyin.",
  conflict:
    "Bu taslak başka bir yerde daha yeni kaydedilmiş ya da artık taslak değil. Üzerine yazılmadı; sayfayı yenileyip değişikliklerinizi tekrar uygulayın.",
  failed: "Taslak şu an kaydedilemedi. Lütfen tekrar deneyin.",
  versionUnknown: "Taslak oluşturuldu ancak son hali okunamadı. Sayfayı yenileyip devam edin.",
  technologiesFailed:
    "Taslak kaydedildi ancak teknoloji etiketleri kaydedilemedi. Lütfen tekrar kaydedin.",
} as const;

/**
 * "Taslak Kaydet" (US-1.1.1 · AC-1.1.1-06, 08). Yazma kalıbı: features/auth/actions.ts.
 *  1) oturum + yetki (lib/auth): yeni ürünse oluşturma yetkisi, varsa ürün ekibi üyeliği
 *  2) taslak seviyesi doğrulama (AC-1.1.1-05): zorunluluk aranmaz
 *  3) yeni ürün → create_draft_product (ürün + Ürün Sahibi + 'created' işlem kaydı, tek fonksiyon)
 *     mevcut taslak → id + draft + silinmemiş + sürüm koşuluyla güncelleme
 *  4) slug çakışması slug alanına hata olarak döner
 *
 * Kullanıcı kimliği formdan alınmaz; create_draft_product oturumdaki kullanıcıyı kullanır.
 * "Taslak Kaydet" işlem kaydına yazılmaz (yalnızca oluşturma, fonksiyonun içinde).
 */
export async function saveDraft(
  _prev: SaveDraftState,
  formData: FormData,
): Promise<SaveDraftState> {
  await requireUser("/products/new");

  const version = parseDraftVersion(formData);
  if (!version.ok) return { error: SAVE_DRAFT_MESSAGES.invalidVersion };
  const current = version.data;

  if (current) await requireProductMember(current.id);
  else await requireProductCreator();

  // Mevcut taslak bilgisi her yanıtta geri döner: hata sonrası tekrar kaydetmek yeni ürün açmaz.
  const keep = (state: SaveDraftState): SaveDraftState =>
    current ? { product: current, ...state } : state;

  // Sabit liste kontrolü sunucuda, veritabanındaki seçeneklere göre yapılır (ekran atlansa da).
  const options = await listProductFormOptions();
  if (!options.ok) return keep({ error: options.error });

  const parsed = parseProductDraft(formData, toAllowedCodes(options.data));
  if (!parsed.ok) return keep({ fieldErrors: parsed.fieldErrors });

  return current ? updateDraft(current, parsed.data) : createDraft(parsed.data);
}

async function createDraft(draft: ProductDraft): Promise<SaveDraftState> {
  const supabase = await createClient();
  const created = await createDraftProduct(supabase, draft);

  if (created.ok) return { success: true, product: created.data };
  if (created.kind === "version_unknown") {
    log("create_draft_product sürüm okunamadı", created.error);
    // Sürüm boş: sonraki kayıt yeni ürün açmaz, "sayfayı yenileyin" hatası alır.
    return {
      error: SAVE_DRAFT_MESSAGES.versionUnknown,
      product: { id: created.id, updated_at: "" },
    };
  }
  if (isSlugConflict(created.error)) return { fieldErrors: { slug: SLUG_TAKEN_ERROR } };
  log("create_draft_product", created.error);
  return { error: SAVE_DRAFT_MESSAGES.failed };
}

async function updateDraft(current: DraftVersion, draft: ProductDraft): Promise<SaveDraftState> {
  const supabase = await createClient();
  const db = supabase.schema("marketplace");
  const { technologies, ...fields } = draft;

  // Koşullu güncelleme: beklenen durum ve sürüm tutmazsa 0 satır döner, üzerine yazılmaz.
  // updated_at açıkça yenilenir; veritabanında tetikleyici varsa onun değeri geçerli olur.
  const { data, error } = await db
    .from("products")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", current.id)
    .eq("status", "draft")
    .eq("is_deleted", false)
    .eq("updated_at", current.updated_at)
    .select("id, updated_at");

  if (error) {
    if (isSlugConflict(error)) {
      return { product: current, fieldErrors: { slug: SLUG_TAKEN_ERROR } };
    }
    log("products update", error);
    return { product: current, error: SAVE_DRAFT_MESSAGES.failed };
  }
  const saved = data?.[0];
  if (!saved) return { product: current, error: SAVE_DRAFT_MESSAGES.conflict };

  // ATOMİK DEĞİL: ürün güncellendikten sonra etiketler değiştirilir. Tek fonksiyon
  // (update_draft_product) şema ekibinden istendi; gelene kadar hata yeni sürümle bildirilir.
  const product: DraftVersion = { id: saved.id, updated_at: saved.updated_at };
  const removed = await db.from("product_technologies").delete().eq("product_id", current.id);
  const inserted =
    removed.error || technologies.length === 0
      ? { error: removed.error }
      : await db
          .from("product_technologies")
          .insert(technologies.map((code) => ({ product_id: current.id, technology_code: code })));
  if (inserted.error) {
    log("product_technologies", inserted.error);
    return { product, error: SAVE_DRAFT_MESSAGES.technologiesFailed };
  }

  return { success: true, product };
}

/**
 * Slug benzersizlik ihlali (AC-1.1.1-06). VARSAYIM: Postgres unique ihlali `23505` döner ve kısıt
 * adı (ör. products_slug_key) ya da ayrıntı ("Key (slug)=…") "slug" içerir. Kısıt adına bağlı kalınmaz.
 */
function isSlugConflict(error: Pick<PostgrestError, "code" | "message" | "details"> | null) {
  if (error?.code !== "23505") return false;
  return [error.message, error.details].some((text) => text?.includes("slug"));
}

function log(where: string, error: PostgrestError | null) {
  console.error(`[product-submission] saveDraft · ${where}:`, error?.message ?? "bilinmeyen hata");
}
