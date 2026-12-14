import type { TeamFieldErrors, TeamFormValues } from "./types";

export const TEAM_NAME_MAX_LENGTH = 100;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Türkçe büyük/küçük harf farkı gözetmeden ekip adı normalleştirme (`İ/i`, `I/ı`).
 * Veritabanındaki `marketplace.normalize_team_name` ve `teams_name_tr_key` ile birebir aynıdır.
 */
export function normalizeTeamName(name: string): string {
  return name.trim().replaceAll("İ", "i").replaceAll("I", "ı").toLowerCase();
}

export type TeamFormParseResult =
  | { ok: true; data: TeamFormValues }
  | { ok: false; values: TeamFormValues; fieldErrors: TeamFieldErrors };

/** Yeni ekip ve ekip düzenleme formları için çalışma anı doğrulaması (T-089). */
export function parseTeamForm(form_data: FormData): TeamFormParseResult {
  const raw_name = form_data.get("name");
  const name = typeof raw_name === "string" ? raw_name.trim() : "";

  const raw_active = form_data.get("is_active");
  const is_active = raw_active === "true";

  const raw_periods = form_data.getAll("period_ids");
  const period_ids_set = new Set<string>();
  let invalid_period = false;

  for (const entry of raw_periods) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    if (!UUID_PATTERN.test(trimmed)) {
      invalid_period = true;
      continue;
    }
    period_ids_set.add(trimmed);
  }

  const period_ids = [...period_ids_set];
  const values: TeamFormValues = { name, is_active, period_ids };
  const fieldErrors: TeamFieldErrors = {};

  if (!name) {
    fieldErrors.name = "Ekip adı zorunludur.";
  } else if ([...name].length > TEAM_NAME_MAX_LENGTH) {
    fieldErrors.name = `Ekip adı en fazla ${TEAM_NAME_MAX_LENGTH} karakter olabilir.`;
  }

  if (invalid_period) {
    fieldErrors.period_ids = "Geçersiz dönem seçimi.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, values, fieldErrors };
  }

  return { ok: true, data: values };
}
