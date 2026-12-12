/**
 * Seçki veri tipleri. Alan adları divizyon-veri #220 (`marketplace.selections`,
 * `selection_products`, `list_selection_products`) ile aynıdır; sunum durumu ve erişim sayacı
 * henüz şemada yoktur (sentetik, bkz. synthetic.ts).
 */

export type SelectionStatus = "draft" | "published" | "closed" | "archived";

export type Selection = {
  id: string;
  title: string;
  description: string | null;
  /** YYYY-MM-DD, etkinlik günü (Europe/Istanbul). */
  event_date: string;
  status: SelectionStatus;
  /** 8 karakter, `23456789ABCDEFGHJKMNPQRSTUVWXYZ`. Seçkinin genel bağlantısı bu kodla çözülür. */
  short_code: string;
  updated_at: string;
};

/**
 * Seçkideki ürün: `selection_products` satırı (+ `list_selection_products` alanları); `slug` ve
 * `summary` ziyaretçiye açık `public_products`'tan gelir. `is_public` false ise ürün vitrinde
 * değildir, sunuma girmez.
 */
export type SelectionProduct = {
  product_id: string;
  position: number;
  note: string | null;
  /** Ürünün bu seçkideki kısa kodu (8 karakter, seçki koduyla aynı alfabe). */
  short_code: string;
  name: string;
  slug: string;
  summary: string;
  team_name: string | null;
  cover_path: string | null;
  is_public: boolean;
};

export type PresentationPhase = "not_started" | "opening" | "live" | "closing" | "ended";

/** Sunum durumu kaydı: sunumun doğruluk kaynağı (sahne yazar, izleyiciler okur). */
export type PresentationState = {
  selection_id: string;
  phase: PresentationPhase;
  current_product_id: string | null;
  /** İlk sunuldukları sırayla, tekrarsız. */
  presented_product_ids: string[];
  /** Taslak seçkiyle yapılan prova; izleyiciye yansımaz. */
  is_rehearsal: boolean;
  updated_at: string;
};

/** Erişim kanalı: QR, elle yazılan kısa bağlantı, seçki sayfasındaki "Ürün Sayfasına Git". */
export type AccessChannel = "qr" | "short_link" | "selection_page";

/** `resolve_short_code` dönüşü. `available`: seçki Yayında (bağlantılar yalnızca o zaman açılır). */
export type ShortCodeTarget = {
  kind: "selection" | "product";
  available: boolean;
  selection_id: string;
  /** Yalnızca ürün kodunda. */
  product_slug: string | null;
};
