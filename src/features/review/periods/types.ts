import type { FormState } from "@/shared/result";

/** `marketplace.list_periods()` satırı (yalnız Program Ekibi). Tarihler `YYYY-MM-DD`. */
export type ReviewPeriod = {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  is_current: boolean;
  /** Silinmemiş ürün sayısı, arşivli dahil. 0'dan büyükse dönem silinemez. */
  product_count: number;
  /** Koşullu güncelleme ve silmenin sürümü. */
  updated_at: string;
};

/** Formda girilen değerler: hata olursa alanlar korunur. */
export type PeriodFormValues = {
  name: string;
  starts_on: string;
  ends_on: string;
};

export type PeriodFormState = FormState & { values?: PeriodFormValues };

export type PeriodFormAction = (
  state: PeriodFormState,
  form_data: FormData,
) => Promise<PeriodFormState>;

export type DeletePeriodAction = (state: FormState) => Promise<FormState>;
