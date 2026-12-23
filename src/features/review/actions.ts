"use server";

import { revalidatePath } from "next/cache";
import { hasPermissionHint, isProductMember, requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseDictionaries, expireShowcaseProducts } from "@/shared/cache/tags";
import type { FormState } from "@/shared/result";
import { OWN_TEAM_PRODUCT } from "./own_team";
import { isPastPeriodProductRpc } from "./past-products/rpc";
import { is_current_period } from "./product_period/current_period";
import { PERIOD_MESSAGES } from "./product_period/messages";
import { parse_product_version, parse_unpublish_input, UNPUBLISH_REASON_ERROR } from "./schemas";

const NO_ACCESS = "Ürün okunamadı ya da yayından kaldırma yetkiniz yok.";
const CHANGED = "Ürün başka bir oturumda değişti. Sayfayı yenileyip tekrar deneyin.";

type ArchiveTransition = "archive_product" | "unarchive_product";

const ARCHIVE_TRANSITIONS = {
  archive_product: {
    expected_status: "published",
    wrong_status: "Ürün artık yayında değil.",
    no_access: "Ürün okunamadı ya da arşivleme yetkiniz yok.",
    failed: "Ürün şu an arşivlenemiyor. Lütfen tekrar deneyin.",
  },
  unarchive_product: {
    expected_status: "archived",
    wrong_status: "Ürün artık arşivde değil.",
    no_access: "Ürün okunamadı ya da yayına alma yetkiniz yok.",
    failed: "Ürün şu an yayına alınamıyor. Lütfen tekrar deneyin.",
  },
} as const;

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** RPC `null` döndüğünde nedeni ayırmak için ürün yeniden okunur. */
async function explain_no_change(
  supabase: ServerClient,
  version: { product_id: string; updated_at: string },
  messages: { expected_status: string; wrong_status: string; no_access: string },
): Promise<FormState> {
  const { data: product, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select("status, updated_at")
    .eq("id", version.product_id)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error) console.error("[review] ürün okuma:", error.message);
  if (error || !product) return { error: messages.no_access };
  if (product.status !== messages.expected_status) return { error: messages.wrong_status };
  if (product.updated_at !== version.updated_at) return { error: CHANGED };
  return { error: messages.no_access };
}

/** Kendi ekibinin ürünü: liste yenilenir, düğme pasif görünür. */
function own_team(product_id: string): FormState {
  revalidate_product(product_id);
  return { error: OWN_TEAM_PRODUCT };
}

function revalidate_product(product_id: string) {
  revalidatePath("/review/published");
  revalidatePath("/");
  revalidatePath("/showcase/[slug]", "page");
  revalidatePath(`/products/${product_id}`);
  expireShowcaseProducts({ id: product_id, includeCollections: true });
}

export async function unpublish_product(
  product_id: string,
  updated_at: string,
  _state: FormState,
  reason: string,
): Promise<FormState> {
  await requireProgramTeam();

  const input = parse_unpublish_input(product_id, updated_at, reason);
  if (!input.ok) return input.state;
  // Kendi ekibinin ürünü (PO 10 Ara): RPC çağrılmaz.
  if (await isProductMember(input.data.product_id)) return own_team(input.data.product_id);

  const supabase = await createClient();
  const marketplace = supabase.schema("marketplace");
  const { data, error } = await marketplace.rpc("unpublish_product", {
    p_product_id: input.data.product_id,
    p_updated_at: input.data.updated_at,
    p_reason: input.data.reason,
  });

  if (error) {
    if (error.code === "22023") return { fieldErrors: { reason: UNPUBLISH_REASON_ERROR } };
    // Hint önce: aksi halde kendi ekibinin ürünü "yetkiniz yok" gibi gösterilir.
    if (hasPermissionHint(error, "own_team_product")) return own_team(input.data.product_id);
    if (error.code === "42501") return { error: NO_ACCESS };

    console.error("[review] unpublish_product:", error.message);
    return { error: "Ürün şu an yayından kaldırılamıyor. Lütfen tekrar deneyin." };
  }

  if (data === null) {
    return explain_no_change(supabase, input.data, {
      expected_status: "published",
      wrong_status: "Ürün artık yayında değil.",
      no_access: NO_ACCESS,
    });
  }

  revalidate_product(input.data.product_id);
  return { success: true };
}

async function change_archive_status(
  transition: ArchiveTransition,
  product_id: string,
  updated_at: string,
): Promise<FormState> {
  await requireProgramTeam();

  const input = parse_product_version(product_id, updated_at);
  if (!input.ok) return input.state;
  if (await isProductMember(input.data.product_id)) return own_team(input.data.product_id);

  const messages = ARCHIVE_TRANSITIONS[transition];
  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc(transition, {
    p_product_id: input.data.product_id,
    p_updated_at: input.data.updated_at,
  });

  if (error) {
    if (hasPermissionHint(error, "own_team_product")) return own_team(input.data.product_id);
    if (error.code === "42501") return { error: messages.no_access };

    console.error(`[review] ${transition}:`, error.message);
    return { error: messages.failed };
  }

  if (data === null) return explain_no_change(supabase, input.data, messages);

  revalidate_product(input.data.product_id);
  return { success: true };
}

export async function archive_product(product_id: string, updated_at: string): Promise<FormState> {
  return change_archive_status("archive_product", product_id, updated_at);
}

export async function unarchive_product(
  product_id: string,
  updated_at: string,
): Promise<FormState> {
  return change_archive_status("unarchive_product", product_id, updated_at);
}

export async function set_product_past_period(
  product_id: string,
  expected_mark: boolean,
  _state: FormState,
  form_data: FormData,
): Promise<FormState> {
  await requireProgramTeam();
  const value = form_data.get("is_past_period");
  if (value !== "true" && value !== "false") return { error: "Evet ya da Hayır seçin." };

  const supabase = await createClient();
  if (value === "true") {
    // T-173: güncel dönemdeki ürün geçmiş dönem olarak işaretlenemez ("Hayır" her zaman serbest).
    const product = await supabase
      .schema("marketplace")
      .from("products")
      .select("period_id")
      .eq("id", product_id)
      .maybeSingle();
    if (product.error) return { error: PERIOD_MESSAGES.read_failed };
    const current = await is_current_period(supabase, product.data?.period_id ?? null);
    if (!current.ok) return { error: current.error };
    if (current.data) return { error: PERIOD_MESSAGES.current_period_past };
  }

  const { data, error } = await supabase.schema("marketplace").rpc("set_product_past_period", {
    p_product_id: product_id,
    p_is_past_period: value === "true",
    p_expected_mark: expected_mark,
  });

  if (error?.code === "42501") return { error: "Geçmiş dönem işaretini değiştirme yetkiniz yok." };
  if (error?.code === "22023" && error.hint === "current_period_past") {
    return { error: PERIOD_MESSAGES.current_period_past };
  }
  if (error) {
    console.error("[review] geçmiş dönem işareti:", error.message);
    return { error: "Geçmiş dönem işareti kaydedilemedi. Lütfen tekrar deneyin." };
  }
  if (data !== true) {
    return { error: "Ürün veya işaret değişti. Sayfayı yenileyip tekrar deneyin." };
  }

  revalidatePath(`/review/${product_id}`);
  expireShowcaseProducts({ id: product_id });
  expireShowcaseDictionaries();
  return { success: true };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ürünün dönemini değiştirir (T-092 · US-6.3.1 · AC-6.3.1-03): yalnızca Program Ekibi, her durumdaki
 * ürüne incelemesiz. `period_id` boşsa dönem boşaltılır. Sözleşme: divizyon-veri
 * `docs/marketplace/donem.md` · "Ürüne dönem atama" (`set_product_period`).
 *  - koşul `products.updated_at`: eşzamanlı ikinci işlem `null` alır, hiçbir şey yazılmaz
 *  - aynı değer yazılmaz, mevcut sürüm döner (mükerrer tıklama kayıt üretmez)
 *  - silinmiş/olmayan dönem `23503` (`period_not_found`)
 * Yazım `products.updated_at`'i ilerletir; vitrin ve ürün ekibi ekranı yeni dönemi okur.
 */
export async function set_product_period(
  product_id: string,
  expected_updated_at: string,
  _state: FormState,
  form_data: FormData,
): Promise<FormState> {
  await requireProgramTeam();
  const raw = form_data.get("period_id");
  if (typeof raw !== "string") return { error: PERIOD_MESSAGES.invalid };
  const period_id = raw.trim() === "" ? null : raw.trim();
  if (period_id !== null && !UUID.test(period_id)) return { error: PERIOD_MESSAGES.invalid };

  const supabase = await createClient();
  // T-173: geçmiş işaretli ürün güncel döneme geçirilemez; dönemi boşaltmak serbest.
  const target_is_current = await is_current_period(supabase, period_id);
  if (!target_is_current.ok) return { error: target_is_current.error };
  if (target_is_current.data) {
    const past = await isPastPeriodProductRpc(supabase, product_id);
    if (past.error) return { error: PERIOD_MESSAGES.read_failed };
    if (past.data === true) return { error: PERIOD_MESSAGES.current_period_past };
  }

  const { data, error } = await supabase.schema("marketplace").rpc("set_product_period", {
    p_product_id: product_id,
    // Üretilen tipte `p_period_id` boş olamaz; SQL `null`'ı "dönemi boşalt" olarak kabul eder (donem.md).
    p_period_id: period_id as string,
    p_expected_updated_at: expected_updated_at,
  });

  if (error?.code === "42501") return { error: PERIOD_MESSAGES.no_access };
  if (error?.code === "23503") return { error: PERIOD_MESSAGES.period_gone };
  if (error?.code === "22023" && error.hint === "current_period_past") {
    return { error: PERIOD_MESSAGES.current_period_past };
  }
  if (error) {
    console.error("[review] dönem ataması:", error.message);
    return { error: PERIOD_MESSAGES.failed };
  }
  if (data === null) return { error: PERIOD_MESSAGES.changed };

  revalidatePath(`/review/${product_id}`);
  expireShowcaseProducts({ id: product_id });
  expireShowcaseDictionaries();
  return { success: true };
}
