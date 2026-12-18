import type { PostgrestError } from "@supabase/supabase-js";
import type { PeriodFormState, PeriodFormValues } from "./types";

export const NO_PERMISSION_ERROR = "Bu işlem için Program Ekibi yetkisi gerekli.";
export const STALE_ERROR =
  "Dönem başka biri tarafından değiştirildi ya da silindi. Sayfayı yenileyip tekrar dene.";
export const SAVE_ERROR = "Dönem şu an kaydedilemedi. Biraz sonra tekrar dene.";
export const DELETE_ERROR = "Dönem şu an silinemedi. Biraz sonra tekrar dene.";
export const HAS_PRODUCTS_ERROR = "Bu dönemin ürünleri var; ürünü olan dönem silinemez.";

/**
 * Veritabanı hata sözleşmesi (`docs/marketplace/donem.md`): kod + `hint`. Benzersizlik ve
 * çakışma yalnız veritabanında denetlenir; ad, tarih ve sıra kuralları burada da var, ama yarış
 * ya da atlanmış doğrulama için veritabanının cevabı da alan hatasına çevrilir.
 */
export function mapPeriodSaveError(
  error: Pick<PostgrestError, "code" | "hint" | "details">,
  values: PeriodFormValues,
): PeriodFormState {
  const base = { values };
  if (error.code === "42501") return { ...base, error: NO_PERMISSION_ERROR };
  if (error.code === "23505") {
    return {
      ...base,
      fieldErrors: { name: `“${values.name.trim()}” adında bir dönem zaten var.` },
    };
  }
  if (error.code === "23P01") {
    const other = error.details?.trim();
    return {
      ...base,
      fieldErrors: {
        starts_on: other
          ? `Tarih aralığı “${other}” dönemiyle çakışıyor.`
          : "Tarih aralığı başka bir dönemle çakışıyor.",
      },
    };
  }
  if (error.code === "22023") {
    if (error.hint === "name_length") {
      return { ...base, fieldErrors: { name: "Dönem adı 1–50 karakter olmalı." } };
    }
    if (error.hint === "date_order") {
      return { ...base, fieldErrors: { ends_on: "Bitiş tarihi başlangıçtan önce olamaz." } };
    }
    return { ...base, error: "Başlangıç ve bitiş tarihini seç." };
  }
  console.error("[review/periods] kaydetme:", error.code, error.hint);
  return { ...base, error: SAVE_ERROR };
}
