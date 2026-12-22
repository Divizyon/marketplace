import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";

/**
 * `marketplace.public_profile_timeline` satırı (divizyon-veri #282). Görünüm kapalı ya da pasif
 * profili, gizlenen ürünü ve `show_timeline` kapalı profili hiç döndürmez; `show_periods` kapalıysa
 * `period_*` alanları `null` gelir. Bu kurallar uygulamada tekrar yazılmaz.
 */
export type TimelineRow = {
  product_id: string | null;
  kind: string | null;
  occurred_at: string | null;
  is_estimated: boolean | null;
  previous_maturity: string | null;
  new_maturity: string | null;
  previous_project_role: string | null;
  previous_role_label: string | null;
  project_role: string | null;
  role_label: string | null;
  period_name: string | null;
  period_starts_on: string | null;
  period_ends_on: string | null;
};

/** Çizelgede gösterilebilecek ürün: profilde (rolüyle) listelenen ürünlerden gelir. */
export type TimelineProduct = {
  product_id: string;
  slug: string;
  name: string;
  /** Kişinin bu üründeki güncel rolü (`public_profile_products.role_label`). */
  role_label: string | null;
  archived: boolean;
  /** Logo, yoksa kapak; ikisi de yoksa `null` (baş harf çizilir). */
  icon_url: string | null;
};

export type TimelineMaturityStep = {
  maturity: Maturity;
  occurred_at: string;
  /** Tahmini başlangıç: ekranda işaretli gösterilir (AC-7.1.2). */
  is_estimated: boolean;
};

export type TimelineRoleChange = { from: string; to: string; occurred_at: string };

export type TimelineNode = TimelineProduct & {
  first_published_at: string | null;
  maturity_steps: TimelineMaturityStep[];
  role_changes: TimelineRoleChange[];
};

export type TimelinePeriod = { name: string; starts_on: string; ends_on: string | null };

export type TimelineGroup = {
  key: string;
  /** `null`: "Dönem belirtilmemiş" grubu (dönemsiz ürün ya da dönemler gizli). */
  period: TimelinePeriod | null;
  nodes: TimelineNode[];
};

export const NO_PERIOD_GROUP_KEY = "no-period";

function isMaturity(value: string | null): value is Maturity {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value);
}

function byOccurred<T extends { occurred_at: string }>(a: T, b: T): number {
  if (a.occurred_at === b.occurred_at) return 0;
  return a.occurred_at < b.occurred_at ? -1 : 1;
}

/** Rol adı: etiket varsa etiket, yoksa proje rolü kodu; boşsa `null`. */
function roleName(label: string | null, code: string | null): string | null {
  return label?.trim() || code?.trim() || null;
}

/**
 * Katkı zaman çizelgesini kurar (T-112 · AC-7.1.2-01..04). Saf fonksiyondur.
 * - Yalnızca profilde listelenen ürünler çizilir; görünümün döndürdüğü başka ürün atlanır.
 * - Çizelge yeniden eskiye akar (AC-7.1.2-01): dönemler başlangıç tarihine göre en yeni önce;
 *   `period_*` boş olan ürünler en sonda
 *   "Dönem belirtilmemiş" grubunda. Dönem gizliyse görünüm adı zaten döndürmez.
 * - Grup içinde ürünler ilk yayın tarihine göre en yeni önce (tarihsiz olan sonda, sonra ad).
 * - Düğüm içindeki olgunluk adımları ilerlemeyi anlattığı için eskiden yeniye kalır.
 * - Olgunluk adımları ve rol değişimleri tarih sırasıyla; aynı rolden aynı role "değişim" atlanır.
 */
export function buildTimeline(
  rows: readonly TimelineRow[],
  products: readonly TimelineProduct[],
): TimelineGroup[] {
  const product_by_id = new Map(products.map((p) => [p.product_id, p]));
  const nodes = new Map<string, TimelineNode>();
  const period_by_product = new Map<string, TimelinePeriod>();

  for (const row of rows) {
    const product = row.product_id ? product_by_id.get(row.product_id) : undefined;
    if (!product) continue;

    let node = nodes.get(product.product_id);
    if (!node) {
      node = { ...product, first_published_at: null, maturity_steps: [], role_changes: [] };
      nodes.set(product.product_id, node);
    }

    if (row.period_name && row.period_starts_on && !period_by_product.has(product.product_id)) {
      period_by_product.set(product.product_id, {
        name: row.period_name,
        starts_on: row.period_starts_on,
        ends_on: row.period_ends_on,
      });
    }

    if (!row.occurred_at) continue;

    if (row.kind === "first_published") {
      if (!node.first_published_at || row.occurred_at < node.first_published_at) {
        node.first_published_at = row.occurred_at;
      }
    } else if (row.kind === "maturity" && isMaturity(row.new_maturity)) {
      node.maturity_steps.push({
        maturity: row.new_maturity,
        occurred_at: row.occurred_at,
        is_estimated: row.is_estimated === true,
      });
    } else if (row.kind === "role_changed") {
      const from = roleName(row.previous_role_label, row.previous_project_role);
      const to = roleName(row.role_label, row.project_role);
      if (from && to && from !== to) {
        node.role_changes.push({ from, to, occurred_at: row.occurred_at });
      }
    }
  }

  const groups = new Map<string, TimelineGroup>();
  for (const node of nodes.values()) {
    node.maturity_steps.sort(byOccurred);
    node.role_changes.sort(byOccurred);
    const period = period_by_product.get(node.product_id) ?? null;
    const key = period ? `${period.starts_on}|${period.name}` : NO_PERIOD_GROUP_KEY;
    let group = groups.get(key);
    if (!group) {
      group = { key, period, nodes: [] };
      groups.set(key, group);
    }
    group.nodes.push(node);
  }

  for (const group of groups.values()) {
    group.nodes.sort((a, b) => {
      if (a.first_published_at !== b.first_published_at) {
        if (!a.first_published_at) return 1;
        if (!b.first_published_at) return -1;
        return a.first_published_at < b.first_published_at ? 1 : -1;
      }
      return a.name.localeCompare(b.name, "tr-TR");
    });
  }

  return [...groups.values()].sort((a, b) => {
    if (!a.period) return 1;
    if (!b.period) return -1;
    if (a.period.starts_on !== b.period.starts_on) {
      return a.period.starts_on < b.period.starts_on ? 1 : -1;
    }
    return a.period.name.localeCompare(b.period.name, "tr-TR");
  });
}
