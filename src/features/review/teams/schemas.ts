import type { TeamFieldErrors, TeamFormValues } from "./types";

export const TEAM_NAME_MAX_LENGTH = 100;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TR_UPPER_MAP: Record<string, string> = {
  İ: "i",
  I: "ı",
  Ç: "ç",
  Ş: "ş",
  Ğ: "ğ",
  Ü: "ü",
  Ö: "ö",
};

const TR_FOLD_MAP: Record<string, string> = {
  ş: "s",
  ğ: "g",
  ü: "u",
  ö: "o",
  ç: "c",
  ı: "i",
};

/**
 * Büyük/küçük harf ve Türkçe karakter farkı (`ş/s, ğ/g, ü/u, ö/o, ç/c, ı/i`) gözetmeden
 * ekip adı normalleştirme. Veritabanındaki `marketplace.normalize_team_name` ile birebir aynıdır.
 */
export function normalizeTeamName(name: string): string {
  return name
    .trim()
    .replace(/[İIÇŞĞÜÖ]/g, (ch) => TR_UPPER_MAP[ch] ?? ch)
    .toLowerCase()
    .replace(/[şğüöçı]/g, (ch) => TR_FOLD_MAP[ch] ?? ch);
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
