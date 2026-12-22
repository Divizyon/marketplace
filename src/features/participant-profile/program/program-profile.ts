import { UNITS, type UnitCode } from "@/shared/units/units";

/** Seçki durumları; `features/selection` buradan içe aktarılamadığı için etiketler burada durur. */
export const SELECTION_STATUS_LABELS = {
  draft: "Taslak",
  published: "Yayında",
  closed: "Kapalı",
  archived: "Arşivlendi",
} as const;
export type SelectionStatus = keyof typeof SELECTION_STATUS_LABELS;

export type ProgramSelection = {
  id: string;
  title: string;
  status: SelectionStatus;
  event_date: string;
  product_count: number;
};

/** İnceleme sayılan işlemler (`activity_log.action`). */
export const DECISION_ACTIONS = [
  "published",
  "rejected",
  "revision_approved",
  "revision_rejected",
] as const;

export type ProgramReview = {
  id: number;
  action: string;
  created_at: string;
  product_name: string;
  team_name: string | null;
  unit: UnitCode | null;
};

export type TeamMember = { user_id: string; full_name: string };

export type UnitQueue = { unit: UnitCode; published: number; waiting: number };

export type ProgramProfile = {
  user_id: string;
  full_name: string;
  headline: string | null;
  photo_url: string | null;
  selections: ProgramSelection[];
  upcoming_count: number;
  /** Yayındaki ürünlerin kararları, en yeni önce; en fazla `REVIEW_LIMIT` kayıt. */
  reviews: ProgramReview[];
  has_more_reviews: boolean;
  /** İncelenen farklı ürün sayısı. */
  reviewed_product_count: number;
  units: UnitQueue[];
  /** İnceleme kararı vermiş diğer etkin hesaplar; ada göre sıralı. */
  other_members: TeamMember[];
};

type SelectionRow = {
  id: string;
  title: string;
  status: string;
  event_date: string;
  selection_products: readonly unknown[];
};

/** Bilinmeyen durum kodu atlanır. */
export function buildSelections(rows: readonly SelectionRow[]): ProgramSelection[] {
  return rows.flatMap(({ selection_products, status, ...row }) =>
    Object.hasOwn(SELECTION_STATUS_LABELS, status)
      ? [{ ...row, status: status as SelectionStatus, product_count: selection_products.length }]
      : [],
  );
}

/** Günü geçmemiş taslak ve yayındaki seçkiler. `today`: Europe/Istanbul, `YYYY-AA-GG`. */
export function countUpcoming(selections: readonly ProgramSelection[], today: string): number {
  return selections.filter(
    (s) => (s.status === "draft" || s.status === "published") && s.event_date >= today,
  ).length;
}

/** Birim başına yayındaki ürün ve karar bekleyen başvuru + güncelleme sayısı. */
export function buildUnitQueues(
  products: readonly { category: string | null; status: string }[],
  revision_categories: readonly (string | null)[],
  category_units: ReadonlyMap<string, string | null>,
): UnitQueue[] {
  const in_unit = (unit: string, category: string | null) =>
    category !== null && category_units.get(category) === unit;
  return UNITS.map(({ code }) => {
    const own = products.filter((p) => in_unit(code, p.category));
    return {
      unit: code,
      published: own.filter((p) => p.status === "published").length,
      waiting:
        own.filter((p) => p.status === "pending_review").length +
        revision_categories.filter((c) => in_unit(code, c)).length,
    };
  });
}
