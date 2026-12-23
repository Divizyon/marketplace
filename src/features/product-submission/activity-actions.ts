"use server";

import { unstable_rethrow } from "next/navigation";
import { PRODUCT_MEMBERSHIP_REQUIRED, requireProductMember } from "@/lib/auth/permissions";
import { loadProductActivityLogPage } from "@/shared/activity-log/queries";
import type { ProductHistoryPage } from "@/shared/activity-log/types";
import { fail, type Result } from "@/shared/result";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ekip ürün sayfasında "Daha fazla" düğmesiyle bir önceki işlem geçmişi sayfasını okur
 * (CU-z8r3fed2vj). Yetki sunucuda `requireProductMember` ile, veritabanında RPC ile doğrulanır.
 */
export async function loadMoreProductActivity(
  product_id: string,
  before_id: number,
): Promise<Result<ProductHistoryPage>> {
  if (!UUID_PATTERN.test(product_id) || !Number.isSafeInteger(before_id) || before_id <= 0) {
    return fail("Geçersiz işlem geçmişi isteği.");
  }

  try {
    await requireProductMember(product_id);
  } catch (error) {
    unstable_rethrow(error);
    return fail(PRODUCT_MEMBERSHIP_REQUIRED);
  }

  return loadProductActivityLogPage(product_id, { before_id });
}
