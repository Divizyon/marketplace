"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { parseFillMissingInfoInput } from "./schemas";
import {
  formatFillMissingInfoResultMessage,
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

  if (error.code === "22023") {
    const message = error.message.toLowerCase();
    if (message.includes("ekip")) return "Seçilen ekip bulunamadı.";
    if (message.includes("olgunluk")) return "Seçilen olgunluk seviyesi geçersiz.";
    if (message.includes("alan")) return "En az bir alan seçilmelidir: ekip, sprint veya olgunluk.";
    if (message.includes("ürün listesi")) {
      return "Tek seferde 1 ile 200 arasında ürün güncellenebilir.";
    }
    return "Gönderilen bilgiler geçersiz. Seçimlerinizi kontrol edip tekrar deneyin.";
  }

  console.error("[review/missing-info] fill_product_missing_info:", error.message);
  return GENERIC_ERROR;
}

function revalidateUpdatedProducts(productIds: string[]) {
  revalidatePath("/review");
  revalidatePath("/review/published");
  revalidatePath("/review/missing-info");
  revalidatePath("/");
  revalidatePath("/showcase/[slug]", "page");
  for (const productId of productIds) {
    revalidatePath(`/review/${productId}`);
    revalidatePath(`/products/${productId}`);
  }
}

/**
 * Tekli veya toplu eksik bilgi atama (T-085):
 * `marketplace.fill_product_missing_info(uuid[], uuid, bigint, text)` RPC'sini çağırır.
 * Ekip bir kez atanır, mevcut ekip değiştirilmez (ekibi dolu ürünlerde ekip atlanır).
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
  const marketplace = supabase.schema("marketplace");

  const { data, error } = await marketplace.rpc("fill_product_missing_info", {
    p_product_ids: parsed.data.product_ids,
    ...(parsed.data.team_id !== null ? { p_team_id: parsed.data.team_id } : {}),
    ...(parsed.data.sprint_id !== null ? { p_sprint_id: parsed.data.sprint_id } : {}),
    ...(parsed.data.maturity !== null ? { p_maturity: parsed.data.maturity } : {}),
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
