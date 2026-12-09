import type { Maturity, ProductStatus } from "@/shared/product-status";
import type { RevisionField } from "@/shared/revision/revision-fields";
import type { ReviewChecklistItem } from "./checklist";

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

/** Ürün görseli. `url` kısa ömürlü imzalı URL; üretilemediyse `null` ve ProductDetail çizmez. */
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

/**
 * Ziyaretçinin göreceği içerik: ilk başvuruda kayıttaki değerler, bekleyen revizyonda yayındaki
 * sürüme revizyon değişiklikleri uygulanmış hali. `category` vitrindeki gibi ham değerdir.
 */
export type PreviewContent = {
  name: string | null;
  summary: string | null;
  description: string | null;
  category: string | null;
  support_email: string | null;
  video_url: string | null;
  /** `platforms.label`; platform yoksa ya da okunamadıysa `null` (satır çizilmez). */
  platform_label: string | null;
  /** `partners.name`; partner yoksa ya da okunamadıysa `null` (satır çizilmez). */
  partner_name: string | null;
};

/**
 * Önizleme verisi. Ürün ekibi bilinçli olarak YOK: ekip adlarının ziyaretçiye görünürlüğü açık
 * konu (Profil görünürlük izni, AGENTS.md · Açık konular); karar gelince eklenecek.
 */
export type ReviewPreviewData = {
  /** Kaydın kendisi (yayındaki ürünse yayındaki sürüm). */
  product: {
    id: string;
    slug: string | null;
    name: string | null;
    status: ProductStatus;
    maturity: Maturity | null;
    updated_at: string;
  };
  content: PreviewContent;
  /** Bekleyen revizyonda `diffRevision` sonucu; diğer durumlarda boş. */
  changed_fields: RevisionField[];
  /** Ortak kontrol listesi, Program Ekibi görünümünde (düzenleme hedefi yok, nötr mesajlar). */
  checklist: ReviewChecklistItem[];
  state: PreviewState;
  /** Yayındaki üründe en son revizyon; diğer durumlarda `null`. */
  revision: { id: string; status: string; submitted_at: string | null } | null;
  images: PreviewImage[];
  links: PreviewLink[];
};

export type ReviewPreviewLookup =
  { kind: "found"; preview: ReviewPreviewData } | { kind: "not_found" };
