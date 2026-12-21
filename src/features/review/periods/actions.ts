"use server";

import { revalidatePath } from "next/cache";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseDictionaries, expireShowcaseProducts } from "@/shared/cache/tags";
import type { FormState } from "@/shared/result";
import {
  DELETE_ERROR,
  HAS_PRODUCTS_ERROR,
  mapPeriodSaveError,
  NO_PERMISSION_ERROR,
  STALE_ERROR,
} from "./errors";
import { parsePeriodForm } from "./schemas";
import type { PeriodFormState } from "./types";

function revalidatePeriods() {
  revalidatePath("/review/periods");
  // Yeni ya da değişen dönem vitrin filtresinde görünür (T-095).
  revalidatePath("/");
  expireShowcaseDictionaries();
  expireShowcaseProducts();
}

/** Yeni dönem (`create_period`). Mükerrer tıklamada ikinci istek `duplicate_name` alır. */
export async function createPeriodAction(
  _state: PeriodFormState,
  form_data: FormData,
): Promise<PeriodFormState> {
  await requireProgramTeam();
  const parsed = parsePeriodForm(form_data);
  if (!parsed.ok) return { values: parsed.values, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.schema("marketplace").rpc("create_period", {
    p_name: parsed.data.name,
    p_starts_on: parsed.data.starts_on,
    p_ends_on: parsed.data.ends_on,
  });
  if (error) return mapPeriodSaveError(error, parsed.data);

  revalidatePeriods();
  return { success: true };
}

/**
 * Ad ve tarih değişikliği (`update_period`), okunan `updated_at`'e koşullu. Ürünlerin dönemi
 * değişmez: ürün döneme kimlikle bağlıdır. `null` = dönem silinmiş ya da başkası değiştirmiş.
 */
export async function updatePeriodAction(
  period_id: string,
  expected_updated_at: string,
  _state: PeriodFormState,
  form_data: FormData,
): Promise<PeriodFormState> {
  await requireProgramTeam();
  const parsed = parsePeriodForm(form_data);
  if (!parsed.ok) return { values: parsed.values, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("update_period", {
    p_id: period_id,
    p_name: parsed.data.name,
    p_starts_on: parsed.data.starts_on,
    p_ends_on: parsed.data.ends_on,
    p_expected_updated_at: expected_updated_at,
  });
  if (error) return mapPeriodSaveError(error, parsed.data);
  if (data === null) return { values: parsed.data, error: STALE_ERROR };

  revalidatePeriods();
  return { success: true };
}

/** Dönemi siler (`delete_period`, `is_deleted`). Ürünü olan dönem veritabanında da reddedilir. */
export async function deletePeriodAction(
  period_id: string,
  expected_updated_at: string,
): Promise<FormState> {
  await requireProgramTeam();

  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketplace").rpc("delete_period", {
    p_id: period_id,
    p_expected_updated_at: expected_updated_at,
  });
  if (error?.code === "42501") return { error: NO_PERMISSION_ERROR };
  if (error?.code === "23503") return { error: HAS_PRODUCTS_ERROR };
  if (error) {
    console.error("[review/periods] silme:", error.code, error.hint);
    return { error: DELETE_ERROR };
  }
  if (data !== true) return { error: STALE_ERROR };

  revalidatePeriods();
  return { success: true };
}
