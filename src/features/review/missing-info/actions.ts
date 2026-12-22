"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseDictionaries, expireShowcaseProducts } from "@/shared/cache/tags";
import { listPastPeriodProductIdsRpc } from "../past-products/rpc";
import { is_current_period } from "../product_period/current_period";
import { PERIOD_MESSAGES } from "../product_period/messages";
import { fillProductMissingInfoRpc } from "./rpc";
import { parseFillMissingInfoInput } from "./schemas";
import {
  AT_LEAST_ONE_FIELD_ERROR,
  formatFillMissingInfoResultMessage,
  PERIOD_NOT_FOUND_ERROR,
  isFillMissingInfoResultCode,
  type FillMissingInfoActionResult,
  type FillMissingInfoItemResult,
} from "./types";

const NO_PERMISSION_ERROR = "Bu işlem için Program Ekibi yazma yetkisi gereklidir.";
const SPRINT_ERROR = "Seçilen sprint bulunamadı ya da henüz başlamamış.";
const GENERIC_ERROR = "Eksik bilgiler şu an kaydedilemiyor. Lütfen tekrar deneyin.";

function mapRpcError(error: PostgrestError): string {
  if (error.code === "42501") return NO_PERMISSION_ERROR;
  if (error.code === "23514") return SPRINT_ERROR;
  // products_guard_period: silinmiş ya da olmayan dönem (hint = period_not_found). Çağrı durur, hiçbir şey yazılmaz.
  if (error.code === "23503") return PERIOD_NOT_FOUND_ERROR;

  if (error.code === "22023") {
    if (error.hint === "current_period_past") return PERIOD_MESSAGES.current_period_past;
    const message = error.message.toLowerCase();
    // "en az bir alan gerekli: ekip, sprint, …" metni "ekip" de içerdiği için önce bakılır.
    if (message.includes("alan")) return AT_LEAST_ONE_FIELD_ERROR;
    if (message.includes("ekip")) return "Seçilen ekip bulunamadı.";
    if (message.includes("olgunluk")) return "Seçilen olgunluk seviyesi geçersiz.";
    if (message.includes("ürün listesi")) {
      return "Tek seferde 1 ile 200 arasında ürün güncellenebilir.";
    }
    return "Gönderilen bilgiler geçersiz. Seçimlerinizi kontrol edip tekrar deneyin.";
  }

  console.error("[review/missing-info] fill_product_missing_info:", error.message);
  return GENERIC_ERROR;
}

function revalidateUpdatedProducts(productIds: string[]) {
  revalidatePath("/(program)/review", "layout");
  revalidatePath("/review/published");
  revalidatePath("/review/missing-info");
  revalidatePath("/");
  revalidatePath("/showcase/[slug]", "page");
  for (const productId of productIds) {
    revalidatePath(`/review/${productId}`);
    revalidatePath(`/products/${productId}`);
  }
  expireShowcaseProducts({ ids: productIds, includeCollections: true });
  expireShowcaseDictionaries();
}

/**
 * Tekli veya toplu eksik bilgi atama (T-085):
 * `marketplace.fill_product_missing_info(uuid[], uuid, bigint, text, uuid)` RPC'sini çağırır.
 * Ekip ve dönem bir kez atanır, mevcut değer değiştirilmez (dolu ürünlerde o alan atlanır).
 * Silinmiş ya da olmayan dönem `23503` ile bütün çağrıyı durdurur.
 * İncelemeye gitmez; 6 ürün bazlı sonuç kodunu (`updated`, `unchanged`, `not_found`,
 * `sprint_not_applicable`, `maturity_not_allowed`, `live_link_required`) Türkçe mesajlara çevirir.
 */
export async function fillProductMissingInfoAction(
  rawInput: unknown,
): Promise<FillMissingInfoActionResult> {
  await requireProgramTeam();

  const parsed = parseFillMissingInfoInput(rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      ...(parsed.fieldErrors ? { fieldErrors: parsed.fieldErrors } : {}),
    };
  }

  const supabase = await createClient();

  // T-173: geçmiş işaretli ürüne güncel dönem atanamaz; veritabanındaki kuralla aynı, ikisi de hiç yazmaz.
  const current = await is_current_period(supabase, parsed.data.period_id);
  if (!current.ok) return { ok: false, error: current.error };
  if (current.data) {
    const past = await listPastPeriodProductIdsRpc(supabase);
    if (past.error) return { ok: false, error: PERIOD_MESSAGES.read_failed };
    if (parsed.data.product_ids.some((id) => past.data?.includes(id))) {
      return { ok: false, error: PERIOD_MESSAGES.current_period_past };
    }
  }

  const { data, error } = await fillProductMissingInfoRpc(supabase, {
    p_product_ids: parsed.data.product_ids,
    ...(parsed.data.team_id !== null ? { p_team_id: parsed.data.team_id } : {}),
    ...(parsed.data.sprint_id !== null ? { p_sprint_id: parsed.data.sprint_id } : {}),
    ...(parsed.data.maturity !== null ? { p_maturity: parsed.data.maturity } : {}),
    ...(parsed.data.period_id !== null ? { p_period_id: parsed.data.period_id } : {}),
  });

  if (error) {
    return { ok: false, error: mapRpcError(error) };
  }

  const results: FillMissingInfoItemResult[] = [];
  const updatedProductIds: string[] = [];
  let updated_count = 0;
  let unchanged_count = 0;
  let skipped_count = 0;

  for (const row of data ?? []) {
    if (!isFillMissingInfoResultCode(row.result)) {
      console.error("[review/missing-info] bilinmeyen sonuç kodu:", row.result);
      return {
        ok: false,
        error: "Beklenmeyen bir sonuç alındı. Sayfayı yenileyip kontrol edin.",
      };
    }

    results.push({
      product_id: row.product_id,
      result: row.result,
      message: formatFillMissingInfoResultMessage(row.result),
      updated_at: row.updated_at,
    });

    if (row.result === "updated") {
      updated_count += 1;
      updatedProductIds.push(row.product_id);
    } else if (row.result === "unchanged") {
      unchanged_count += 1;
    } else {
      skipped_count += 1;
    }
  }

  if (updatedProductIds.length > 0) {
    revalidateUpdatedProducts(updatedProductIds);
  }

  return {
    ok: true,
    data: {
      results,
      updated_count,
      unchanged_count,
      skipped_count,
    },
  };
}
