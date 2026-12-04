import type { ProductStatus } from "@/shared/product-status";

/** Ürünlerim satırı (AC-1.1.3-01). Gerekçe metni taşınmaz; yalnızca "geri çevrildi" bilgisi. */
export type MyProduct = {
  id: string;
  name: string;
  category: string;
  status: ProductStatus;
  updated_at: string;
  /** Taslak + rejection_reason dolu (AC-1.1.3-02). */
  isRejected: boolean;
  /** Yayında + bekleyen revizyon var (AC-1.1.3-03). */
  hasPendingRevision: boolean;
};

export type MyProductsPage = {
  items: MyProduct[];
  total: number;
};
