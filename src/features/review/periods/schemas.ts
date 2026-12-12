import { PERIOD_NAME_MAX, PERIOD_NAME_MIN } from "@/shared/periods/types";
import type { PeriodFormValues } from "./types";

export type PeriodFieldErrors = Partial<Record<keyof PeriodFormValues, string>>;

export type ParsePeriodResult =
  | { ok: true; data: PeriodFormValues }
  | { ok: false; values: PeriodFormValues; fieldErrors: PeriodFieldErrors };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function text(form_data: FormData, key: keyof PeriodFormValues): string {
  const value = form_data.get(key);
  return typeof value === "string" ? value : "";
}

/** `YYYY-MM-DD` ve takvimde gerçek bir gün (ör. 2025-02-30 geçersiz). */
export function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Dönem formunun sunucu doğrulaması (AGENTS.md: ekran kontrolleri atlansa da geçersiz kayıt
 * kaydedilmez). Kurallar veritabanıyla aynı: ad `btrim` sonrası 1–50, tarihler zorunlu,
 * bitiş ≥ başlangıç. Benzersizlik ve çakışmayı veritabanı denetler.
 */
export function parsePeriodForm(form_data: FormData): ParsePeriodResult {
  const values: PeriodFormValues = {
    name: text(form_data, "name"),
    starts_on: text(form_data, "starts_on"),
    ends_on: text(form_data, "ends_on"),
  };
  const name = values.name.trim();
  const fieldErrors: PeriodFieldErrors = {};

  if (name.length < PERIOD_NAME_MIN) {
    fieldErrors.name = "Dönem adını yaz.";
  } else if (name.length > PERIOD_NAME_MAX) {
    fieldErrors.name = `En fazla ${PERIOD_NAME_MAX} karakter olmalı, şu an ${name.length}.`;
  }

  if (!values.starts_on) fieldErrors.starts_on = "Başlangıç tarihini seç.";
  else if (!isValidDate(values.starts_on)) fieldErrors.starts_on = "Geçerli bir tarih seç.";

  if (!values.ends_on) fieldErrors.ends_on = "Bitiş tarihini seç.";
  else if (!isValidDate(values.ends_on)) fieldErrors.ends_on = "Geçerli bir tarih seç.";

  if (!fieldErrors.starts_on && !fieldErrors.ends_on && values.ends_on < values.starts_on) {
    fieldErrors.ends_on = "Bitiş tarihi başlangıçtan önce olamaz.";
  }

  if (Object.keys(fieldErrors).length > 0) return { ok: false, values, fieldErrors };
  return { ok: true, data: { ...values, name } };
}
