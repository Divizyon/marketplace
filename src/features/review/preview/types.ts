import type { Maturity, ProductStatus } from "@/shared/product-status";
import type { RevisionField } from "@/shared/revision/revision-fields";
import type { DecisionState } from "../decision/types";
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
  /**
   * Oturumdaki Program Ekibi üyesi ürünün ekibinde (PO 10 Ara): başvuru incelemede olsa da onay ve
   * ret pasiftir. Yalnız true iken bulunur.
   */
  own_team?: true;
};

/** B-15: saklı kontrol sonucu; `null` "kontrol edilmedi". */
export type LinkCheckStatus = "ok" | "failed";

/** Ürün görseli. `url` kısa ömürlü imzalı URL; üretilemediyse `null` ve ProductDetail çizmez. */
export type PreviewImage = { id: string; kind: string; position: number; url: string | null };

export type PreviewLink = {
  link_type: string;
  /** Sözlükte okunabilir bir etiket varsa `link_types.label`. */
  label?: string;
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
  /** `platforms.label`, sözlük sırasıyla; platform yoksa ya da okunamadıysa boş (satır çizilmez). */
  platform_labels: string[];
  /** `partners.name`; partner yoksa ya da okunamadıysa `null` (satır çizilmez). */
  partner_name: string | null;
  /** `sources.label`; kaynak yoksa ya da okunamadıysa `null` (satır çizilmez). */
  source_label: string | null;
  /**
   * Sprint etiketi (`shared/sprints` · `withSprintLabels`); kaynak `'sprint_case'` değilse, sprint
   * yoksa ya da liste okunamadıysa `null` (satır çizilmez).
   */
  sprint_name: string | null;
  /**
   * `technologies.label`, sözlükteki sırayla; sözlükte olmayan kod atlanır. Teknoloji yoksa ya da
   * sözlük okunamadıysa boş (bölüm çizilmez).
   */
  technology_labels: string[];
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
  /**
   * Yayındaki üründe en son revizyon; diğer durumlarda `null`. `updated_at` revizyonun sürüm
   * metnidir (DB'den geldiği gibi; onay/ret RPC'lerine beklenen sürüm olarak gider).
   */
  revision: { id: string; status: string; submitted_at: string | null; updated_at: string } | null;
  /**
   * Yayına çıkacak değerlerde partner var mı (revizyonda düzenlenmiş `partner_id`)? Varsa onayda
   * partner onay kutusu zorunludur (T-020). Partner adı okunamasa da kimliğe göre karar verilir.
   */
  has_partner: boolean;
  images: PreviewImage[];
  links: PreviewLink[];
};

export type ReviewPreviewLookup =
  { kind: "found"; preview: ReviewPreviewData } | { kind: "not_found" };

/** Ret formundan action'a giden veri (T-021). Gerekçe kırpılmış metindir. */
export type RejectionPayload = { reason: string; rejected_fields: RevisionField[] | null };

/** `publish_product` / `approve_product_revision`, kimlik ve sürüm bağlanmış hâli. */
export type ApprovalAction = (
  state: DecisionState,
  partner_approved: boolean,
) => Promise<DecisionState>;

/** `reject_product` / `reject_product_revision`, kimlik ve sürüm bağlanmış hâli. */
export type RejectionAction = (
  state: DecisionState,
  payload: RejectionPayload,
) => Promise<DecisionState>;
