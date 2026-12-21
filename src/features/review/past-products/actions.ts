"use server";

import { revalidatePath } from "next/cache";
import { hasPermissionHint, isProductMember, requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseProducts } from "@/shared/cache/tags";
import type { FormState } from "@/shared/result";
import { OWN_TEAM_PRODUCT } from "../own_team";
import { is_current_period } from "../product_period/current_period";
import { PERIOD_MESSAGES } from "../product_period/messages";
import { parse_unpublish_input, UNPUBLISH_REASON_ERROR } from "../schemas";
import { evaluatePastProductPublishChecklist } from "./checklist";
import {
  archiveProgramManagedProductRpc,
  createPastPeriodProductRpc,
  deletePastPeriodDraftRpc,
  findSimilarProductsRpc,
  publishPastPeriodProductRpc,
  updatePastPeriodProductRpc,
} from "./rpc";
import { loadCategoryUnits } from "./queries";
import { parsePastProductForm } from "./schemas";
import {
  E6_SCOPE_REQUIRED_ERROR,
  PAST_PERIOD_SCOPE_REQUIRED_ERROR,
  checkProductE6Scope,
} from "./scope";
import type { PastProductFieldErrors, PastProductFormState, SimilarProductMatch } from "./types";

const NO_PERMISSION_ERROR = "Bu işlem için Program Ekibi geçmiş dönem ürün yetkisi gerekli.";
const SAVE_ERROR = "Geçmiş dönem ürünü kaydedilemedi. Birazdan tekrar dene.";
const PUBLISH_ERROR = "Ürün yayımlanamadı. Eksik alanları kontrol edip tekrar dene.";
const DELETE_ERROR = "Taslak silinemedi. Birazdan tekrar dene.";
const ARCHIVE_ERROR = "Ürün şu an arşivlenemiyor. Birazdan tekrar dene.";
const STALE_ERROR = "Kayıt başka bir işlemle değişmiş. Sayfayı yenileyip tekrar dene.";
const DUPLICATE_SLUG_ERROR = "Bu sayfa adresi başka bir üründe kullanılıyor.";
const INVALID_FIELDS_ERROR = "Girilen alan değerleri geçersiz. Alanları kontrol edip tekrar dene.";
const REQUIRED_PUBLISH_FIELDS_ERROR =
  "Yayındaki veya arşivdeki geçmiş dönem ürününde zorunlu alanlar boş bırakılamaz.";

function mapE6PermissionError(hint?: string | null): string {
  if (hint === "past_period_product_required") return PAST_PERIOD_SCOPE_REQUIRED_ERROR;
  if (hint === "program_managed_product_required") return E6_SCOPE_REQUIRED_ERROR;
  return NO_PERMISSION_ERROR;
}

function revalidatePastProducts(opts?: { id?: string; slug?: string | null }) {
  revalidatePath("/review/past-products");
  revalidatePath("/review/published");
  revalidatePath("/");
  expireShowcaseProducts({ id: opts?.id, slug: opts?.slug, includeCollections: true });
}

/** Benzer adlı silinmemiş ürünleri arar (T-086 · AC-6.1.1-03; engellemez, bilgilendirici uyarı). */
export async function checkSimilarProductsAction(name: string): Promise<SimilarProductMatch[]> {
  await requireProgramTeam();
  const trimmed = name.trim();
  if (trimmed.length < 2) return [];

  const supabase = await createClient();
  const { data, error } = await findSimilarProductsRpc(supabase, { p_name: trimmed });
  if (error || !data) return [];
  return data;
}

/**
 * Geçmiş dönem ürünü oluşturur; `intent === "publish"` ise zorunlu alan kontrol listesini geçip
 * incelemesiz doğrudan yayımlar (T-086 · AC-6.1.1-01..05).
 */
export async function createPastProductAction(
  _state: PastProductFormState,
  form_data: FormData,
): Promise<PastProductFormState> {
  await requireProgramTeam();
  const parsed = parsePastProductForm(form_data);
  if (!parsed.ok) return { values: parsed.values, fieldErrors: parsed.fieldErrors };

  if (parsed.intent === "publish") {
    const units = await loadCategoryUnits();
    const checklist = evaluatePastProductPublishChecklist(
      parsed.data,
      units.get(parsed.data.category ?? ""),
    );
    if (!checklist.ready) {
      const fieldErrors: PastProductFieldErrors = {};
      for (const item of checklist.missing) {
        fieldErrors[item.field] = item.reason
          ? `${item.label}: ${item.reason}`
          : `${item.label} zorunludur.`;
      }
      return {
        values: parsed.data,
        fieldErrors,
        error: "Yayımlamak için eksik alanları tamamla.",
      };
    }
  }

  const supabase = await createClient();
  // T-173: bu form her zaman geçmiş dönem ürünü yazar; güncel dönem seçilemez.
  const current = await is_current_period(supabase, parsed.data.period_id);
  if (!current.ok) return { values: parsed.data, error: current.error };
  if (current.data) return { values: parsed.data, error: PERIOD_MESSAGES.current_period_past };

  const { data: created, error: create_error } = await createPastPeriodProductRpc(supabase, {
    p_name: parsed.data.name,
    p_summary: parsed.data.summary,
    p_description: parsed.data.description,
    p_category: parsed.data.category,
    p_platform: parsed.data.platform,
    p_source: parsed.data.source,
    p_slug: parsed.data.slug,
    p_partner_id: parsed.data.partner_id,
    p_support_email: parsed.data.support_email,
    p_maturity: parsed.data.maturity,
    p_video_url: parsed.data.video_url,
    p_technologies: parsed.data.technologies,
    p_sprint_id: parsed.data.sprint_id,
    p_period_id: parsed.data.period_id,
    p_team_id: parsed.data.team_id,
  });

  if (create_error?.code === "22023" && create_error.hint === "current_period_past") {
    return { values: parsed.data, error: PERIOD_MESSAGES.current_period_past };
  }
  if (create_error?.code === "42501") {
    return { values: parsed.data, error: mapE6PermissionError(create_error.hint) };
  }
  if (create_error?.code === "22023") {
    return { values: parsed.data, error: INVALID_FIELDS_ERROR };
  }
  if (create_error?.code === "23505") {
    return { values: parsed.data, fieldErrors: { slug: DUPLICATE_SLUG_ERROR } };
  }
  if (create_error) {
    console.error("[review/past-products] create:", create_error.code, create_error.hint);
    return { values: parsed.data, error: SAVE_ERROR };
  }

  const row = created?.[0];
  if (!row) return { values: parsed.data, error: SAVE_ERROR };

  if (parsed.intent === "publish") {
    const { data: published_at_ver, error: publish_error } = await publishPastPeriodProductRpc(
      supabase,
      { p_product_id: row.id, p_expected_updated_at: row.updated_at },
    );

    if (publish_error || !published_at_ver) {
      console.error("[review/past-products] publish:", publish_error?.code, publish_error?.hint);
      revalidatePastProducts();
      const publish_err_msg =
        publish_error?.code === "42501"
          ? mapE6PermissionError(publish_error.hint)
          : publish_error?.code === "22023" && publish_error.hint === "missing_required_fields"
            ? "Taslak oluşturuldu ancak yayımlamak için zorunlu alanlar eksik."
            : "Taslak oluşturuldu ancak yayımlama tamamlanamadı. Taslak listesinden tekrar dene.";
      return {
        values: parsed.data,
        created_id: row.id,
        error: publish_err_msg,
      };
    }

    revalidatePastProducts();
    return { success: true, published: true, created_id: row.id };
  }

  revalidatePastProducts();
  return { success: true, published: false, created_id: row.id };
}

/**
 * Program Ekibinin yönettiği ürünü US-6.1.1 kurallarıyla incelemesiz ve anında düzenler
 * (T-087 · AC-6.1.2-01). Ürün durumu istemciden alınmaz, sunucuda veritabanından okunur;
 * yayındaki veya arşivdeki üründe zorunlu yayımlama alanları boş bırakılamaz.
 */
export async function updatePastProductAction(
  product_id: string,
  expected_updated_at: string,
  _state: PastProductFormState,
  form_data: FormData,
): Promise<PastProductFormState> {
  await requireProgramTeam();
  const parsed = parsePastProductForm(form_data);
  if (!parsed.ok) return { values: parsed.values, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok) {
    return { values: parsed.data, error: scope.reason === "not_found" ? STALE_ERROR : SAVE_ERROR };
  }
  if (!scope.is_program_managed) {
    return { values: parsed.data, error: E6_SCOPE_REQUIRED_ERROR };
  }

  // T-173: yalnızca geçmiş işaretli ürün güncel döneme alınamaz (Pasif ekipli ürün serbest).
  if (scope.is_past_period) {
    const current = await is_current_period(supabase, parsed.data.period_id);
    if (!current.ok) return { values: parsed.data, error: current.error };
    if (current.data) return { values: parsed.data, error: PERIOD_MESSAGES.current_period_past };
  }

  if (scope.is_past_period && (scope.status === "published" || scope.status === "archived")) {
    const units = await loadCategoryUnits();
    const checklist = evaluatePastProductPublishChecklist(
      parsed.data,
      units.get(parsed.data.category ?? ""),
    );
    if (!checklist.ready) {
      const fieldErrors: PastProductFieldErrors = {};
      for (const item of checklist.missing) {
        fieldErrors[item.field] = item.reason
          ? `${item.label}: ${item.reason}`
          : `${item.label} zorunludur.`;
      }
      return {
        values: parsed.data,
        fieldErrors,
        error: "Yayındaki veya arşivdeki üründe zorunlu alanlar boş bırakılamaz.",
      };
    }
  }

  const { data: new_ver, error } = await updatePastPeriodProductRpc(supabase, {
    p_product_id: product_id,
    p_expected_updated_at: expected_updated_at,
    p_name: parsed.data.name,
    p_summary: parsed.data.summary,
    p_description: parsed.data.description,
    p_category: parsed.data.category,
    p_platform: parsed.data.platform,
    p_source: parsed.data.source,
    p_slug: parsed.data.slug,
    p_partner_id: parsed.data.partner_id,
    p_support_email: parsed.data.support_email,
    p_maturity: parsed.data.maturity,
    p_video_url: parsed.data.video_url,
    p_technologies: parsed.data.technologies,
    p_sprint_id: parsed.data.sprint_id,
    p_period_id: parsed.data.period_id,
    p_team_id: parsed.data.team_id,
  });

  if (error?.code === "22023" && error.hint === "current_period_past") {
    return { values: parsed.data, error: PERIOD_MESSAGES.current_period_past };
  }
  if (error?.code === "42501") {
    return { values: parsed.data, error: mapE6PermissionError(error.hint) };
  }
  if (error?.code === "22023") {
    return {
      values: parsed.data,
      error:
        error.hint === "missing_required_fields"
          ? REQUIRED_PUBLISH_FIELDS_ERROR
          : INVALID_FIELDS_ERROR,
    };
  }
  if (error?.code === "23505") {
    return { values: parsed.data, fieldErrors: { slug: DUPLICATE_SLUG_ERROR } };
  }
  if (error) {
    console.error("[review/past-products] update:", error.code, error.hint);
    return { values: parsed.data, error: SAVE_ERROR };
  }
  if (!new_ver) return { values: parsed.data, error: STALE_ERROR };

  revalidatePastProducts({ id: product_id, slug: parsed.data.slug });
  revalidatePath(`/review/past-products/${product_id}`);
  if (parsed.data.slug) revalidatePath(`/showcase/${parsed.data.slug}`);
  return { success: true, values: parsed.data };
}

/** Taslak listesindeki geçmiş dönem ürününü incelemesiz doğrudan yayımlar (T-086 · AC-6.1.1-04). */
export async function publishPastDraftAction(
  product_id: string,
  expected_updated_at: string,
): Promise<FormState> {
  await requireProgramTeam();
  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok) return { error: scope.reason === "not_found" ? STALE_ERROR : PUBLISH_ERROR };
  if (!scope.is_past_period) return { error: PAST_PERIOD_SCOPE_REQUIRED_ERROR };

  const { data, error } = await publishPastPeriodProductRpc(supabase, {
    p_product_id: product_id,
    p_expected_updated_at: expected_updated_at,
  });

  if (error?.code === "42501") return { error: mapE6PermissionError(error.hint) };
  if (error?.code === "22023") {
    return {
      error:
        error.hint === "missing_required_fields"
          ? "Yayımlamak için zorunlu alanlar eksik."
          : INVALID_FIELDS_ERROR,
    };
  }
  if (error) {
    console.error("[review/past-products] publish draft:", error.code, error.hint);
    return { error: PUBLISH_ERROR };
  }
  if (!data) return { error: STALE_ERROR };

  revalidatePastProducts();
  return { success: true };
}

/** Yayımlanmamış geçmiş dönem taslağını yumuşak siler (T-086 · AC-6.1.1-06). */
export async function deletePastDraftAction(
  product_id: string,
  expected_updated_at: string,
): Promise<FormState> {
  await requireProgramTeam();
  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, product_id);
  if (!scope.ok) return { error: scope.reason === "not_found" ? STALE_ERROR : DELETE_ERROR };
  if (!scope.is_past_period) return { error: PAST_PERIOD_SCOPE_REQUIRED_ERROR };

  const { data, error } = await deletePastPeriodDraftRpc(supabase, {
    p_product_id: product_id,
    p_expected_updated_at: expected_updated_at,
  });

  if (error?.code === "42501") return { error: mapE6PermissionError(error.hint) };
  if (error) {
    console.error("[review/past-products] delete draft:", error.code, error.hint);
    return { error: DELETE_ERROR };
  }
  if (!data) return { error: STALE_ERROR };

  revalidatePastProducts();
  return { success: true };
}

function revalidateManagedArchive(product_id: string) {
  revalidatePastProducts({ id: product_id });
  revalidatePath(`/review/past-products/${product_id}`);
  revalidatePath("/showcase/[slug]", "page");
  revalidatePath(`/products/${product_id}`);
}

/**
 * Program Ekibinin yönettiği ürünü (geçmiş dönem veya pasif ekip) en az 20 karakter gerekçeyle
 * arşivler (T-087 · AC-6.1.2-02 · QA TS-F6.1-010).
 */
export async function archiveManagedProductAction(
  product_id: string,
  updated_at: string,
  _state: FormState,
  reason: string,
): Promise<FormState> {
  await requireProgramTeam();

  const input = parse_unpublish_input(product_id, updated_at, reason);
  if (!input.ok) return input.state;

  if (await isProductMember(input.data.product_id)) {
    revalidateManagedArchive(input.data.product_id);
    return { error: OWN_TEAM_PRODUCT };
  }

  const supabase = await createClient();
  const scope = await checkProductE6Scope(supabase, input.data.product_id);
  if (!scope.ok) {
    return { error: scope.reason === "not_found" ? STALE_ERROR : ARCHIVE_ERROR };
  }
  if (!scope.is_program_managed) {
    return { error: E6_SCOPE_REQUIRED_ERROR };
  }

  const { data, error } = await archiveProgramManagedProductRpc(supabase, {
    p_product_id: input.data.product_id,
    p_updated_at: input.data.updated_at,
    p_reason: input.data.reason,
  });

  if (error) {
    if (error.code === "22023") return { fieldErrors: { reason: UNPUBLISH_REASON_ERROR } };
    if (hasPermissionHint(error, "own_team_product")) {
      revalidateManagedArchive(input.data.product_id);
      return { error: OWN_TEAM_PRODUCT };
    }
    if (error.code === "42501") return { error: mapE6PermissionError(error.hint) };

    console.error("[review/past-products] archive:", error.code, error.hint);
    return { error: ARCHIVE_ERROR };
  }

  if (data === null) return { error: STALE_ERROR };

  revalidateManagedArchive(input.data.product_id);
  return { success: true };
}
