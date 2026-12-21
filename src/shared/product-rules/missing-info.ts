/**
 * Eksik bilgi tanımı (T-172): eksik türleri, etiketleri, kuralları, kapsam ve `?field=` ayrıştırıcısı.
 * /stats "Eksik bilgiler" kartı, /review/missing-info ve inceleme paneli sekme sayaçları (T-171) aynı
 * sayıları bu dosyadan ve `missing-info.server.ts`'ten alır; tanım yalnız burada değişir.
 */
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { SPRINT_SOURCE } from "./submission-checklist";

/** Türlerin sabit sırası: önce Program Ekibi'nin atayabildikleri, sonra içerik eksikleri. */
export const MISSING_INFO_KINDS = [
  "team",
  "sprint",
  "period",
  "maturity",
  "category",
  "cover",
  "description",
] as const;

export type MissingInfoKind = (typeof MISSING_INFO_KINDS)[number];

/** Program Ekibi'nin "Ata" penceresiyle (`fill_product_missing_info`) doldurabildiği türler. */
export const ASSIGNABLE_MISSING_INFO_KINDS = ["team", "sprint", "period", "maturity"] as const;

export type AssignableMissingInfoKind = (typeof ASSIGNABLE_MISSING_INFO_KINDS)[number];

export function isAssignableMissingInfoKind(
  kind: MissingInfoKind,
): kind is AssignableMissingInfoKind {
  return (ASSIGNABLE_MISSING_INFO_KINDS as readonly string[]).includes(kind);
}

/** Detaylı açıklama alt sınırı (AC-1.1.1-01: 300–3.000 karakter); bunun altı "kısa" sayılır. */
export const SHORT_DESCRIPTION_MIN_LENGTH = 300;

/** Kategori sözlüğünde her birimde ayrı kodla bulunan "Diğer" kategorisinin adı. */
export const OTHER_CATEGORY_LABEL = "Diğer";

/** Panel filtresindeki kısa adlar. */
export const MISSING_INFO_LABELS: Record<MissingInfoKind, string> = {
  team: "Ekip",
  sprint: "Sprint",
  period: "Dönem",
  maturity: "Olgunluk",
  category: "Kategori",
  cover: "Kapak",
  description: "Açıklama",
};

/** Özet satırlarındaki (ör. /stats kartı) açıklayıcı adlar. */
export const MISSING_INFO_SUMMARY_LABELS: Record<MissingInfoKind, string> = {
  team: "Ekibi boş",
  sprint: "Sprinti boş",
  period: "Dönemi boş",
  maturity: "Olgunluğu boş",
  category: `Kategorisi ${OTHER_CATEGORY_LABEL}`,
  cover: "Kapak görseli yok",
  description: `Açıklaması kısa (${SHORT_DESCRIPTION_MIN_LENGTH} karakterden az)`,
};

/**
 * Hangi ürünler sayılır? Silinmiş ürünler (`is_deleted`) her zaman dışarıdadır. `statuses: null`
 * bütün durumlar demektir. Kapsamı değiştirmek (ör. yalnız Yayında) yalnız bu sabiti değiştirmekle olur.
 * Karar (T-172): panelin mevcut kapsamı, taslaklar dahil tüm ürünler. PO teyidi bekleniyor.
 */
export type MissingInfoScope = { readonly statuses: readonly ProductStatus[] | null };

export const MISSING_INFO_SCOPE: MissingInfoScope = { statuses: null };

export function isInMissingInfoScope(
  status: string,
  scope: MissingInfoScope = MISSING_INFO_SCOPE,
): boolean {
  return scope.statuses === null || (scope.statuses as readonly string[]).includes(status);
}

/** Kapsamın ekrandaki açıklaması (ör. "Taslaklar dahil tüm ürünler"). */
export function missingInfoScopeNote(scope: MissingInfoScope = MISSING_INFO_SCOPE): string {
  if (scope.statuses === null) return "Taslaklar dahil tüm ürünler";
  const labels = scope.statuses.map((status) => PRODUCT_STATUS_LABELS[status]);
  return `Yalnız ${labels.join(", ")} durumundaki ürünler`;
}

/**
 * Sprint kuralı (T-169): sprint yalnız kaynak `sprint_case` iken zorunludur (AC-1.5.1-01; PO 10 Ara).
 */
export type SprintRequirement = "required" | "not_required" | "no_source";

export function sprintRequirement(source: string | null): SprintRequirement {
  if (source === null || source.trim() === "") return "no_source";
  return source === SPRINT_SOURCE ? "required" : "not_required";
}

/** Sprint eksik mi? Yalnız sprint zorunluyken ve `sprint_id` boşken `true`. */
export function isSprintMissing(source: string | null, sprint_id: number | null): boolean {
  return sprintRequirement(source) === "required" && sprint_id === null;
}

/** Bir ürünün eksik bilgi kararı için gereken alanları. */
export type MissingInfoInput = {
  source: string | null;
  team_id: string | null;
  sprint_id: number | null;
  period_id: string | null;
  maturity: string | null;
  category: string | null;
  description: string | null;
  has_cover: boolean;
};

export type MissingInfoFlags = Record<MissingInfoKind, boolean>;

/** Her tür için ürünün eksik olup olmadığı. `otherCategoryCodes`: "Diğer" kategorisinin kodları. */
export function missingInfoFlags(
  product: MissingInfoInput,
  otherCategoryCodes: ReadonlySet<string>,
): MissingInfoFlags {
  return {
    team: product.team_id === null,
    sprint: isSprintMissing(product.source, product.sprint_id),
    period: product.period_id === null,
    maturity: !product.maturity,
    category: product.category !== null && otherCategoryCodes.has(product.category),
    cover: !product.has_cover,
    description: (product.description ?? "").trim().length < SHORT_DESCRIPTION_MIN_LENGTH,
  };
}

export function hasMissingInfo(flags: MissingInfoFlags): boolean {
  return MISSING_INFO_KINDS.some((kind) => flags[kind]);
}

/** Program Ekibi'nin "Ata" ile doldurabileceği en az bir eksik var mı? */
export function hasAssignableMissingInfo(flags: MissingInfoFlags): boolean {
  return ASSIGNABLE_MISSING_INFO_KINDS.some((kind) => flags[kind]);
}

/** `total`: en az bir eksiği olan ürün sayısı; diğerleri tür başına sayı. */
export type MissingInfoCounts = { total: number } & Record<MissingInfoKind, number>;

export function countMissingInfoFlags(list: readonly MissingInfoFlags[]): MissingInfoCounts {
  const counts: MissingInfoCounts = {
    total: 0,
    team: 0,
    sprint: 0,
    period: 0,
    maturity: 0,
    category: 0,
    cover: 0,
    description: 0,
  };
  for (const flags of list) {
    if (!hasMissingInfo(flags)) continue;
    counts.total += 1;
    for (const kind of MISSING_INFO_KINDS) if (flags[kind]) counts[kind] += 1;
  }
  return counts;
}

/** `?field=` değeri; dizi gelirse ilki alınır. Geçersiz ya da boş değer `null` ("Tümü"). */
export function parseMissingInfoField(raw: unknown): MissingInfoKind | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return (MISSING_INFO_KINDS as readonly string[]).includes(normalized)
    ? (normalized as MissingInfoKind)
    : null;
}

export const MISSING_INFO_PATH = "/review/missing-info";

/** Panel adresi: tür filtresi ve arama birlikte adreste durur. */
export function missingInfoHref({
  field,
  q,
}: { field?: MissingInfoKind | null; q?: string } = {}): string {
  const params = new URLSearchParams();
  if (field) params.set("field", field);
  if (q) params.set("q", q);
  return `${MISSING_INFO_PATH}${params.size ? `?${params}` : ""}`;
}
