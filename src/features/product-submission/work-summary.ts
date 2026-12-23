import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { isRejected } from "./my-products";

/** Özet için gereken en az ürün bilgisi (`read_work_products`). */
export type WorkProduct = {
  id: string;
  name: string;
  slug: string | null;
  status: ProductStatus;
  rejection_reason: string | null;
  updated_at: string;
  has_pending_revision: boolean;
};

const UNNAMED = "Adsız Taslak";
const ROW_LIMIT = 3;

/** Öncelik sırasıyla iş grupları; ürün ilk uyduğu gruptadır. */
const GROUPS = ["rejected", "draft", "in_review", "published", "other"] as const;
type Group = (typeof GROUPS)[number];

function group_of(p: WorkProduct): Group {
  if (isRejected(p.status, p.rejection_reason)) return "rejected";
  if (p.status === "draft") return "draft";
  if (p.status === "pending_review") return "in_review";
  if (p.status === "published") return p.has_pending_revision ? "in_review" : "published";
  return "other";
}

function sentence_of(group: Group, count: number, name: string): [string, string | null] {
  const one = count === 1;
  switch (group) {
    case "rejected":
      return [
        `${count} ürünün düzeltme bekliyor.`,
        one ? `${name} için Program Ekibi not bıraktı.` : null,
      ];
    case "draft":
      return one
        ? ["Taslağın seni bekliyor.", `${name} henüz incelemeye gönderilmedi.`]
        : [`${count} taslağın seni bekliyor.`, null];
    case "in_review":
      return [`${count} ürünün incelemede.`, one ? "Karar çıkınca haber vereceğiz." : null];
    case "published":
      return [`${count} ürünün yayında.`, one ? "Vitrinde herkes görebiliyor." : null];
    case "other":
      return ["Ürünlerini buradan takip edebilirsin.", null];
  }
}

const TAGS: Record<Group, string | null> = {
  rejected: "düzeltme",
  draft: "taslak",
  in_review: "incelemede",
  published: "yayında",
  other: null,
};

function row_of(p: WorkProduct, group: Group) {
  const base = { id: p.id, name: p.name || UNNAMED, href: `/products/${p.id}` };
  switch (group) {
    case "rejected":
      return { ...base, status: "Düzeltme bekliyor", action: "Düzelt", urgent: true };
    case "draft":
      return { ...base, status: "Taslak", action: "Devam et", urgent: true };
    case "in_review":
      return {
        ...base,
        status: p.has_pending_revision ? "Güncelleme incelemede" : "İncelemede",
        action: "Gör",
        urgent: false,
      };
    case "published":
      return {
        ...base,
        href: p.slug ? `/showcase/${p.slug}` : base.href,
        status: "Yayında",
        action: "Gör",
        urgent: false,
      };
    case "other":
      return { ...base, status: PRODUCT_STATUS_LABELS[p.status], action: "Gör", urgent: false };
  }
}

/**
 * Katılımcının ürünlerinden karşılama kartı ve Hesap sekmesi özeti (T-198). Cümledeki sayı yalnız
 * en öncelikli grubun ürün sayısıdır; satırlar aynı öncelikle, eşitlikte yeni güncellenen önde.
 * `can_create` yalnız hiç ürün yokken sonucu değiştirir.
 */
export function summarize_work(products: readonly WorkProduct[], can_create: boolean) {
  if (products.length === 0) {
    const add = can_create ? { label: "Ürün ekle", href: "/products/new", urgent: true } : null;
    return {
      sentence: can_create ? "İlk ürününü ekle." : null,
      detail: can_create ? "Ekibinle yaptığın işi vitrine çıkar." : null,
      rows: [],
      desktop: add,
      mobile: add,
      tag: null,
      pending: false,
    };
  }

  const sorted = products
    .map((product) => ({ product, group: group_of(product) }))
    .sort(
      (a, b) =>
        GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) ||
        Date.parse(b.product.updated_at) - Date.parse(a.product.updated_at),
    );
  const top = sorted[0].group;
  const count = sorted.filter(({ group }) => group === top).length;
  const rows = sorted.slice(0, ROW_LIMIT).map(({ product, group }) => row_of(product, group));
  const [sentence, detail] = sentence_of(top, count, rows[0].name);
  const list = { label: "Ürünlerim", href: "/products", urgent: false };
  const pending = rows[0].urgent;
  return {
    sentence,
    detail,
    rows,
    desktop:
      products.length > ROW_LIMIT ? { ...list, label: `Ürünlerim (${products.length})` } : list,
    mobile: pending ? { label: rows[0].action, href: rows[0].href, urgent: true } : list,
    /** Hesap sayfasında "Ürünlerim" satırının sağındaki kısa etiket. */
    tag: TAGS[top] ? `${count} ${TAGS[top]}` : null,
    /** Kişinin yapması gereken iş var mı (Hesap sekmesindeki nokta). */
    pending,
  };
}
