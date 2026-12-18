import {
  PRODUCT_TEXT_LIMITS,
  SLUG_FORMAT_ERROR,
  SLUG_LIMITS,
  SLUG_PATTERN,
  charLength,
} from "@/shared/product-rules/fields";
import type { PastProductFieldErrors, PastProductInput } from "./types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TECHNOLOGIES = 5;

function readOptionalText(form_data: FormData, key: string): string | null {
  const raw = form_data.get(key);
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readOptionalUuid(
  form_data: FormData,
  key: string,
): { value: string | null; invalid: boolean } {
  const value = readOptionalText(form_data, key);
  if (!value) return { value: null, invalid: false };
  if (!UUID_PATTERN.test(value)) return { value: null, invalid: true };
  return { value, invalid: false };
}

function isValidHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export type PastProductParseResult =
  | { ok: true; data: PastProductInput; intent: "draft" | "publish" }
  | { ok: false; values: PastProductInput; fieldErrors: PastProductFieldErrors };

/**
 * Geçmiş dönem ürünü formu çalışma anı doğrulaması (T-086 · US-6.1.1).
 * Taslakta yalnızca ad zorunludur; yayımlama kuralları `checklist.ts` ile denetlenir.
 * Açıklamada 300 karakter alt sınırı yoktur (yalnız 3000 üst sınırı).
 */
export function parsePastProductForm(form_data: FormData): PastProductParseResult {
  const raw_intent = form_data.get("intent");
  const intent: "draft" | "publish" = raw_intent === "publish" ? "publish" : "draft";

  const name = readOptionalText(form_data, "name") ?? "";
  const summary = readOptionalText(form_data, "summary");
  const description = readOptionalText(form_data, "description");
  const category = readOptionalText(form_data, "category");
  const platform = readOptionalText(form_data, "platform");
  const source = readOptionalText(form_data, "source");
  const slug = readOptionalText(form_data, "slug");
  const support_email = readOptionalText(form_data, "support_email");
  const maturity = readOptionalText(form_data, "maturity");
  const video_url = readOptionalText(form_data, "video_url");

  const partner = readOptionalUuid(form_data, "partner_id");
  const period = readOptionalUuid(form_data, "period_id");
  const team = readOptionalUuid(form_data, "team_id");

  const raw_sprint = readOptionalText(form_data, "sprint_id");
  let sprint_id: number | null = null;
  let invalid_sprint = false;
  if (source === "sprint_case" && raw_sprint) {
    const parsed_sprint = Number(raw_sprint);
    if (!Number.isInteger(parsed_sprint) || parsed_sprint <= 0) {
      invalid_sprint = true;
    } else {
      sprint_id = parsed_sprint;
    }
  }

  const tech_set = new Set<string>();
  for (const item of form_data.getAll("technologies")) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (trimmed) tech_set.add(trimmed);
  }
  const technologies = [...tech_set];

  const values: PastProductInput = {
    name,
    summary,
    description,
    category,
    platform,
    source,
    slug,
    partner_id: partner.value,
    support_email,
    maturity,
    video_url,
    technologies,
    sprint_id,
    period_id: period.value,
    team_id: team.value,
  };

  const fieldErrors: PastProductFieldErrors = {};

  if (!name) {
    fieldErrors.name = "Ürün adı zorunludur.";
  } else if (charLength(name) > PRODUCT_TEXT_LIMITS.name.max) {
    fieldErrors.name = `Ad en fazla ${PRODUCT_TEXT_LIMITS.name.max} karakter olabilir.`;
  }

  if (summary && charLength(summary) > PRODUCT_TEXT_LIMITS.summary.max) {
    fieldErrors.summary = `Özet en fazla ${PRODUCT_TEXT_LIMITS.summary.max} karakter olabilir.`;
  }

  if (description && charLength(description) > PRODUCT_TEXT_LIMITS.description.max) {
    fieldErrors.description = `Açıklama en fazla ${PRODUCT_TEXT_LIMITS.description.max} karakter olabilir.`;
  }

  if (slug) {
    if (charLength(slug) > SLUG_LIMITS.max) {
      fieldErrors.slug = `Sayfa adresi en fazla ${SLUG_LIMITS.max} karakter olabilir.`;
    } else if (!SLUG_PATTERN.test(slug)) {
      fieldErrors.slug = SLUG_FORMAT_ERROR;
    }
  }

  if (partner.invalid) fieldErrors.partner_id = "Geçersiz partner seçimi.";
  if (period.invalid) fieldErrors.period_id = "Geçersiz dönem seçimi.";
  if (team.invalid) fieldErrors.team_id = "Geçersiz ekip seçimi.";
  if (invalid_sprint) fieldErrors.sprint_id = "Geçersiz sprint seçimi.";

  if (support_email && !EMAIL_PATTERN.test(support_email)) {
    fieldErrors.support_email = "Geçerli bir destek e-postası girin.";
  }

  if (video_url && !isValidHttpsUrl(video_url)) {
    fieldErrors.video_url = "Video bağlantısı yalnızca https:// ile başlamalıdır.";
  }

  if (technologies.length > MAX_TECHNOLOGIES) {
    fieldErrors.technologies = `En fazla ${MAX_TECHNOLOGIES} teknoloji etiketi seçilebilir.`;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, values, fieldErrors };
  }

  return { ok: true, data: values, intent };
}
