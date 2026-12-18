/**
 * Akıllı koleksiyonun kuralı (T-126 · AC-8.1.2-01). Saf modül: istemci ve sunucu aynı kuralı kullanır.
 * Alan adları `marketplace.collection_rules` kolonlarıyla aynıdır. Dolu filtrelerin hepsi birden
 * eşleşir (VE); her filtre tek değer alır, boş filtre o alanı sınırlamaz.
 */
import { is_uuid } from "./schemas";
import type { CollectionProduct, SourceOption } from "./types";

export const RULE_FILTERS = [
  "category",
  "platform",
  "maturity",
  "technology",
  "source",
  "sprint_id",
  "period_id",
] as const;
export type RuleFilter = (typeof RULE_FILTERS)[number];

export const RULE_FILTER_LABELS: Record<RuleFilter, string> = {
  category: "Kategori",
  platform: "Platform",
  maturity: "Olgunluk seviyesi",
  technology: "Teknoloji",
  source: "Kaynak",
  sprint_id: "Sprint",
  period_id: "Dönem",
};

/** Adlar vitrindeki sıralamayla aynıdır. */
export const RULE_SORT_LABELS = {
  newest: "En yeni",
  updated: "Son güncellenen",
  name: "Ada göre (A–Z)",
} as const;
export type RuleSort = keyof typeof RULE_SORT_LABELS;

/** Formdaki hâl: seçilmeyen filtre boş metindir. */
export type RuleValues = Record<RuleFilter, string> & { sort_by: string };

export const EMPTY_RULE: RuleValues = {
  category: "",
  platform: "",
  maturity: "",
  technology: "",
  source: "",
  sprint_id: "",
  period_id: "",
  sort_by: "newest",
};

/** Veritabanına yazılacak biçim. */
export type SmartRule = {
  category: string | null;
  platform: string | null;
  maturity: string | null;
  technology: string | null;
  source: string | null;
  sprint_id: number | null;
  period_id: string | null;
  sort_by: RuleSort;
};

export type RuleOptions = Record<RuleFilter, readonly SourceOption[]>;

/** Veritabanı sabit ürünü 1–3 sıralarına yerleştirir. */
export const MAX_PINS = 3;
export const RULE_PREVIEW_LIMIT = 6;

export type RulePreview = {
  /** Kurala uyan bütün ürünler; sabit ve hariç işaretleri hesaba katılmaz. */
  total: number;
  items: CollectionProduct[];
};

export type SmartContents = {
  /** Koleksiyondaki ürünler: önce sabitler, sonra kurala uyanlar. */
  items: CollectionProduct[];
  /** Vitrinde görünen sabitler, sabit sırasıyla; `items`'ın başındadır. */
  pinned_ids: string[];
  /** Vitrinden kalkmış sabitler: görünmez ama yer tutar. */
  hidden_pin_ids: string[];
  /** Hariç tutulanlardan vitrinde görünenler. */
  excluded: CollectionProduct[];
  /** Hariç tutulanlar dışında kurala uyan ürün sayısı; 0 ise yayımlanamaz (AC-8.1.2-02). */
  match_count: number;
};

export type SmartResult =
  | { ok: true; contents: SmartContents }
  | { ok: false; error: string; stale?: boolean; contents?: SmartContents };

export const RULE_EMPTY_ERROR = "En az bir filtre seç.";
export const RULE_INVALID_ERROR = "Seçimlerden biri geçersiz. Sayfayı yenileyip tekrar dene.";
export const RULE_SAVE_FAILED = "Kural kaydedilemedi. Tekrar dene.";
export const RULE_STALE_ERROR = "Kural bu sırada değişti. Değişikliklerin kaydedilmedi.";
export const PIN_LIMIT_ERROR = `En fazla ${MAX_PINS} ürün sabitleyebilirsin. Önce birinin sabitini kaldır.`;
export const PRODUCT_NOT_VISIBLE = "Bu ürün artık vitrinde değil.";
export const NOT_SMART_ERROR = "Bu işlem yalnız akıllı koleksiyonda yapılabilir.";

export function is_rule_sort(value: unknown): value is RuleSort {
  return typeof value === "string" && Object.hasOwn(RULE_SORT_LABELS, value);
}

export function same_rule(a: RuleValues, b: RuleValues): boolean {
  return a.sort_by === b.sort_by && RULE_FILTERS.every((key) => a[key] === b[key]);
}

export function to_rule_values(rule: SmartRule): RuleValues {
  return {
    category: rule.category ?? "",
    platform: rule.platform ?? "",
    maturity: rule.maturity ?? "",
    technology: rule.technology ?? "",
    source: rule.source ?? "",
    sprint_id: rule.sprint_id?.toString() ?? "",
    period_id: rule.period_id ?? "",
    sort_by: rule.sort_by,
  };
}

const CODE_MAX = 64;

/**
 * Biçim doğrulaması; sunucu action'ına ne gelirse gelsin çalışır. Kodun sözlükte olup olmadığını
 * kayıtta veritabanı (yabancı anahtar) denetler. Boş kural reddedilir: bütün ürünleri getirirdi.
 */
export function parse_rule(
  input: unknown,
): { ok: true; rule: SmartRule } | { ok: false; error: string } {
  const invalid = { ok: false, error: RULE_INVALID_ERROR } as const;
  if (typeof input !== "object" || input === null) return invalid;
  const raw = input as Record<string, unknown>;
  const { sort_by } = raw;
  if (!is_rule_sort(sort_by)) return invalid;

  const values = {} as Record<RuleFilter, string | null>;
  for (const key of RULE_FILTERS) {
    const value = raw[key];
    if (typeof value !== "string" || value.length > CODE_MAX) return invalid;
    values[key] = value || null;
  }
  const { sprint_id, period_id, ...codes } = values;
  if (sprint_id !== null && !/^[1-9]\d{0,14}$/.test(sprint_id)) return invalid;
  if (period_id !== null && !is_uuid(period_id)) return invalid;
  if (RULE_FILTERS.every((key) => values[key] === null)) {
    return { ok: false, error: RULE_EMPTY_ERROR };
  }
  return {
    ok: true,
    rule: {
      ...codes,
      sprint_id: sprint_id === null ? null : Number(sprint_id),
      period_id,
      sort_by,
    },
  };
}

/** Yeni sabitin yeri: boş olan ilk sıra. Üçü de doluysa `null`. */
export function free_pin_position(taken: readonly (number | null)[]): number | null {
  for (let position = 1; position <= MAX_PINS; position++) {
    if (!taken.includes(position)) return position;
  }
  return null;
}
