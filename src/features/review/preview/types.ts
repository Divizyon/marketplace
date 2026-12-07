import type { Maturity, ProductStatus } from "@/shared/product-status";

/**
 * Önizleme tipleri. Feature'lar arası import yok (Tech Lead, 7 Ara): product-submission'daki
 * tipler kullanılmaz; burada yalnızca önizlemenin ihtiyacı kadarı tanımlıdır.
 */

/** Önizlenen başvuru türü: ilk yayın başvurusu ya da yayındaki ürünün revizyonu (AC-2.2.1-04). */
export type PreviewKind = "submission" | "revision";

/** Sayfa açılışındaki durumdan çıkan karar (AC-2.2.1-04). */
export type PreviewState = {
  kind: PreviewKind;
  /** Başvuru hâlâ incelemede mi? Değilse onay/ret butonları pasiftir. */
  actionable: boolean;
  /** `actionable` false ise gösterilecek bilgilendirme. */
  notice: string | null;
};

/** B-15: saklı kontrol sonucu; `null` "kontrol edilmedi". */
export type LinkCheckStatus = "ok" | "failed";

/**
 * Ürün görseli. İmzalı URL üreten kod repoda yok (README · Bekleyen önkoşul); `url` o gelene
 * kadar `null`.
 */
export type PreviewImage = { id: string; kind: string; position: number; url: string | null };

export type PreviewLink = {
  link_type: string;
  /** `link_types.label`; okunamazsa kod. */
  label: string;
  title: string;
  url: string;
  check_status: LinkCheckStatus | null;
  checked_at: string | null;
};

export type PreviewMember = {
  user_id: string;
  /** VARSAYIM: ortak.users adı; ziyaretçiye görünürlük kararı açık (AGENTS.md · Açık konular). */
  name: string | null;
  project_role_label: string | null;
  is_owner: boolean;
};

/**
 * Önizleme verisi. Görseller, bağlantılar, ekip ve video şimdilik ekranda yer tutucudadır;
 * önkoşul task'ı (shared) gelince ProductDetail'e prop olarak verilecek.
 */
export type ReviewPreviewData = {
  product: {
    id: string;
    slug: string | null;
    name: string | null;
    status: ProductStatus;
    maturity: Maturity | null;
    updated_at: string;
    video_url: string | null;
  };
  state: PreviewState;
  /** Yayındaki üründe en son revizyon; diğer durumlarda `null`. */
  revision: { id: string; status: string; submitted_at: string | null } | null;
  images: PreviewImage[];
  links: PreviewLink[];
  members: PreviewMember[];
};

export type ReviewPreviewLookup =
  { kind: "found"; preview: ReviewPreviewData } | { kind: "not_found" };
