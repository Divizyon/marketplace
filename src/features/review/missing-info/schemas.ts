import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { parseSearch } from "@/shared/ui/list-search";
import {
  MISSING_FIELD_KINDS,
  AT_LEAST_ONE_FIELD_ERROR,
  type FillMissingInfoFieldErrors,
  type MissingFieldKind,
  type MissingInfoFilter,
} from "./types";

export const MAX_BULK_ASSIGN_PRODUCTS = 200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type FillMissingInfoInput = {
  product_ids: string[];
  team_id: string | null;
  sprint_id: number | null;
  maturity: Maturity | null;
  /** Dönem (AC-5.2.3-01). Dönemi dolu ürünlerde sunucu atlar (ekip kalıbı). */
  period_id: string | null;
};

export type ParseFillMissingInfoResult =
  | { ok: true; data: FillMissingInfoInput }
  | { ok: false; error: string; fieldErrors?: FillMissingInfoFieldErrors };

function isMissingFieldKind(value: string): value is MissingFieldKind {
  return (MISSING_FIELD_KINDS as readonly string[]).includes(value);
}

function isMaturity(value: string): value is Maturity {
  return Object.hasOwn(MATURITY_LABELS, value);
}

export function parseMissingInfoFilter(
  raw?: { field?: unknown; q?: unknown } | null,
): MissingInfoFilter {
  const q = typeof raw?.q === "string" ? parseSearch(raw.q) : "";
  const search = q ? { q } : {};
  if (!raw || typeof raw.field !== "string") return { field: null, ...search };
  const normalized = raw.field.trim().toLowerCase();
  return { field: isMissingFieldKind(normalized) ? normalized : null, ...search };
}

function parseOptionalUuid(
  value: unknown,
  label: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: `${label} geçersiz.` };
  const trimmed = value.trim();
  if (trimmed === "") return { ok: true, value: null };
  if (!UUID.test(trimmed)) return { ok: false, error: `${label} geçersiz.` };
  return { ok: true, value: trimmed };
}

function parseOptionalPositiveInt(
  value: unknown,
  label: string,
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value <= 0) {
      return { ok: false, error: `${label} geçersiz.` };
    }
    return { ok: true, value };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return { ok: true, value: null };
    if (!/^\d+$/.test(trimmed)) return { ok: false, error: `${label} geçersiz.` };
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      return { ok: false, error: `${label} geçersiz.` };
    }
    return { ok: true, value: parsed };
  }
  return { ok: false, error: `${label} geçersiz.` };
}

function parseOptionalMaturity(
  value: unknown,
): { ok: true; value: Maturity | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "Olgunluk seviyesi geçersiz." };
  const trimmed = value.trim();
  if (trimmed === "") return { ok: true, value: null };
  if (!isMaturity(trimmed)) return { ok: false, error: "Olgunluk seviyesi geçersiz." };
  return { ok: true, value: trimmed };
}

/**
 * Tekli veya toplu eksik bilgi atama girdisini doğrular (`fill_product_missing_info` ile uyumlu).
 * 1–200 benzersiz ürün UUID'si ve en az bir alan (`team_id`, `sprint_id`, `period_id`, `maturity`) gerekir.
 */
export function parseFillMissingInfoInput(raw: unknown): ParseFillMissingInfoResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin." };
  }

  const record = raw as Record<string, unknown>;
  const fieldErrors: FillMissingInfoFieldErrors = {};

  const rawIds = record.product_ids;
  const uniqueIds: string[] = [];
  const seen = new Set<string>();

  if (!Array.isArray(rawIds)) {
    fieldErrors.product_ids = "En az bir ürün seçilmelidir.";
  } else {
    for (const item of rawIds) {
      if (typeof item !== "string" || !UUID.test(item.trim())) {
        fieldErrors.product_ids = "Seçilen ürünlerden biri geçersiz.";
        break;
      }
      const id = item.trim();
      const key = id.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueIds.push(id);
      }
    }
    if (!fieldErrors.product_ids) {
      if (uniqueIds.length === 0) {
        fieldErrors.product_ids = "En az bir ürün seçilmelidir.";
      } else if (uniqueIds.length > MAX_BULK_ASSIGN_PRODUCTS) {
        fieldErrors.product_ids = `Tek seferde en fazla ${MAX_BULK_ASSIGN_PRODUCTS} ürün güncellenebilir.`;
      }
    }
  }

  const team = parseOptionalUuid(record.team_id, "Ekip seçimi");
  if (!team.ok) fieldErrors.team_id = team.error;

  const sprint = parseOptionalPositiveInt(record.sprint_id, "Sprint seçimi");
  if (!sprint.ok) fieldErrors.sprint_id = sprint.error;

  const maturity = parseOptionalMaturity(record.maturity);
  if (!maturity.ok) fieldErrors.maturity = maturity.error;

  const period = parseOptionalUuid(record.period_id, "Dönem seçimi");
  if (!period.ok) fieldErrors.period_id = period.error;

  if (Object.keys(fieldErrors).length > 0) {
    const firstError =
      fieldErrors.product_ids ??
      fieldErrors.team_id ??
      fieldErrors.sprint_id ??
      fieldErrors.maturity ??
      fieldErrors.period_id ??
      "Girdi geçersiz.";
    return { ok: false, error: firstError, fieldErrors };
  }

  const team_id = team.ok ? team.value : null;
  const sprint_id = sprint.ok ? sprint.value : null;
  const maturityValue = maturity.ok ? maturity.value : null;
  const period_id = period.ok ? period.value : null;

  if (team_id === null && sprint_id === null && maturityValue === null && period_id === null) {
    return { ok: false, error: AT_LEAST_ONE_FIELD_ERROR };
  }

  return {
    ok: true,
    data: {
      product_ids: uniqueIds,
      team_id,
      sprint_id,
      maturity: maturityValue,
      period_id,
    },
  };
}
