import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";

export const PAGE_SIZE = 20; // AC-1.1.3-04

export type ListParams = { status: ProductStatus | null; page: number };

type RawParams = { [key: string]: string | string[] | undefined };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** URL'den filtre ve sayfa okur; geçersiz değer sessizce varsayılana düşer. */
export function parseListParams(raw: RawParams): ListParams {
  const durum = first(raw.durum);
  const status =
    durum !== undefined && Object.hasOwn(PRODUCT_STATUS_LABELS, durum)
      ? (durum as ProductStatus)
      : null;
  const sayfa = Number(first(raw.sayfa));
  const page = Number.isInteger(sayfa) && sayfa >= 1 ? sayfa : 1;
  return { status, page };
}

export function getPageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

/** "Geri Çevrildi" bir durum değil etikettir: Taslak + dolu gerekçe (AGENTS.md · Ürün kuralları). */
export function isRejected(status: ProductStatus, rejectionReason: string | null): boolean {
  return status === "draft" && !!rejectionReason?.trim();
}
