"use server";

import { requireUser } from "@/lib/auth/session";
import type { FormState } from "@/shared/result";
import { listProductFormOptions } from "./queries";
import { parseProductDraft, toAllowedCodes } from "./schemas";

/**
 * "Taslak Kaydet" — şimdilik YALNIZCA taslak seviyesi doğrulama yapar (AC-1.1.1-05).
 * Zorunluluk ve alt sınır aranmaz. Veritabanına yazma T-002'dedir.
 */
export async function validateProductDraft(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser("/products/new");

  // Sabit liste kontrolü sunucuda, veritabanındaki seçeneklere göre yapılır (ekran atlansa da).
  const options = await listProductFormOptions();
  if (!options.ok) return { error: options.error };

  const parsed = parseProductDraft(formData, toAllowedCodes(options.data));
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };

  // TODO(T-002): taslağı kaydet (ürün + Ürün Sahibi + işlem kaydı).
  return { success: true };
}
