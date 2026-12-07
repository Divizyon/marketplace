/**
 * İncelemeye gönderim için eksik kontrol listesi (T-013 · US-1.5.1, AC-1.5.1-01…04). Saf modül:
 * ekranda canlı liste (form değerleri o anki hâliyle) ve sunucuda gönderim kontrolü (T-014 ·
 * AC-1.5.2-02, kayıtlı veriyle) aynı kuralları kullanır.
 *
 * Kapsam (PO kararı, 7 Ara): sprint ve partner yayın onayı alanlar şemaya gelene kadar listede yer
 * almaz. Partner yayın onayı ürün ekibinin listesinde hiç olmaz (yayımlama adımındadır · AC-2.3.1-01).
 * Teknoloji etiketleri, olgunluk ve destek e-postası isteğe bağlıdır; eksik sayılmaz.
 * Kaynak "Partner projesi" ise partner zorunludur; ekipte en az 1 üye olmalı ve tüm üyelerin proje
 * rolü seçilmiş olmalı (PO, 7 Ara · AC-1.3.1-02). Ürün Sahibi'nin tek başına olması yeter.
 */
import { GALLERY_LIMITS, IMAGE_MESSAGES } from "./image-rules";
import { isCheckedLinkType } from "./links-schemas";
import type { ProductLink } from "./links-types";
import {
  checkProductSubmission,
  normalizeText,
  PRODUCT_TEXT_LIMITS,
  SLUG_FORMAT_ERROR,
  SLUG_LIMITS,
  SLUG_PATTERN,
} from "./schemas";
import type { ProductDraft } from "./types";

/** Her zaman zorunlu form alanları; sırası ekrandaki sıradır. */
const REQUIRED_FIELDS = [
  "name",
  "summary",
  "description",
  "category",
  "platform",
  "source",
  "slug",
] as const satisfies readonly (keyof ProductDraft)[];

/** Listenin okuduğu form alanları: zorunlular ve koşullu zorunlu partner. */
export const CHECKLIST_FIELDS = [
  ...REQUIRED_FIELDS,
  "partner_id",
] as const satisfies readonly (keyof ProductDraft)[];

export type ChecklistField = (typeof CHECKLIST_FIELDS)[number];

const FIELD_LABELS: Record<ChecklistField, string> = {
  name: "Ad",
  summary: "Özet",
  description: "Açıklama",
  category: "Kategori",
  platform: "Platform",
  source: "Kaynak",
  slug: "Sayfa adresi",
  partner_id: "Partner",
};

/**
 * Partneri zorunlu kılan kaynak kodu (`sources.code`, PO 7 Ara). Değer sözlükten gelir; dev'de
 * sözlük doldurulunca bu kodla eşleşmeli.
 */
export const PARTNER_SOURCE = "partner_project";

/** Görseller bölümünün çapası: düzenleme ekranı bölümü bu id ile sarar (AC-1.5.1-03). */
export const IMAGES_ANCHOR = "urun-gorselleri";

/** Ekip sayfasında "Üye ekle" alanını vurgulatan adres parametresi (PO, 7 Ara). */
export const TEAM_FOCUS_PARAM = { name: "focus", value: "team" } as const;

/**
 * Maddenin durumu:
 *  - `done`: tamam
 *  - `missing`: hiç girilmemiş
 *  - `invalid`: girilmiş ama kurala uymuyor (alt sınır, biçim, bağlantıya ulaşılamadı)
 *  - `pending`: sonuç henüz yok (görsel yükleniyor, bağlantı kontrolü sonuçlanmadı); tamam sayılmaz
 *    (AC-1.5.1-02)
 */
export type ChecklistState = "done" | "missing" | "invalid" | "pending";

/** Maddeye tıklanınca gidilecek yer (AC-1.5.1-03): formdaki alan, aynı sayfada bölüm ya da ayrı sayfa. */
export type ChecklistTarget =
  | { kind: "field"; field: ChecklistField }
  | { kind: "section"; id: string }
  | { kind: "page"; href: string };

export type ChecklistItem = {
  id: string;
  label: string;
  state: ChecklistState;
  /** Eksik ya da hatalıysa ne yapılacağı; tamamsa `null`. */
  message: string | null;
  target: ChecklistTarget;
};

export type ChecklistInput = {
  productId: string;
  /** Form alanları; boş alan `null` ya da boş metin. */
  fields: Record<ChecklistField, string | null>;
  /** Bağlantılar ve kontrol sonuçları; okunamadıysa `null` (eksik sayılmaz, "okunamadı"). */
  links: readonly ChecklistLink[] | null;
  /** Kayıtlı görseller; okunamadıysa `null` (eksik sayılmaz, "okunamadı" gösterilir · #49). */
  images: readonly { kind: string }[] | null;
  /** Görsel yüklemesi sürüyor mu (ekranda); sunucuda her zaman `false`. */
  imagesUploading: boolean;
  /** Ekip özeti; okunamadıysa `null`. */
  team: TeamSummary | null;
};

export type ChecklistLink = Pick<ProductLink, "link_type" | "check_status">;

/** Ürün ekibinin özeti: üye sayısı ve proje rolü seçilmemiş üye sayısı. */
export type TeamSummary = { memberCount: number; missingRoleCount: number };

export const CHECKLIST_MESSAGES = {
  linkMissing: "Canlı demo, App Store ya da Google Play bağlantısı ekleyin.",
  linkPending: "Bağlantı kontrolü henüz sonuçlanmadı. Bağlantılar sayfasından kontrol edin.",
  linkFailed:
    "Canlı demo ya da mağaza bağlantısına ulaşılamadı. Adresi düzeltin ya da tekrar kontrol edin.",
  imagesUploading: "Görseller yükleniyor; yükleme bitince kontrol edilecek.",
  imagesUnavailable: "Görseller şu an okunamadı. Sayfayı yenileyip tekrar deneyin.",
  linksUnavailable: "Bağlantılar şu an okunamadı. Sayfayı yenileyip tekrar deneyin.",
  teamUnavailable: "Ürün ekibi şu an okunamadı. Sayfayı yenileyip tekrar deneyin.",
  memberMissing: "Ürün ekibine en az bir üye ekleyin.",
  partnerMissing: "Kaynak “Partner projesi” seçildiğinde partner zorunludur.",
} as const;

/** "N üyenin proje rolü seçilmemiş" mesajı (AC-1.3.1-02). */
export function missingRoleMessage(count: number): string {
  return count === 1
    ? "Bir üyenin proje rolü seçilmemiş. Ekip sayfasından rolünü seçin."
    : `${count} üyenin proje rolü seçilmemiş. Ekip sayfasından rollerini seçin.`;
}

/**
 * Formdaki bir alanın kuralı. Gönderim kuralları `checkProductSubmission`'dan (zorunluluk, alt sınır,
 * slug uzunluğu); üst sınır ve slug biçimi taslak kuralıdır ama canlı listede de gösterilir: kaydı
 * zaten engeller.
 */
function checkField(field: ChecklistField, raw: string | null): ChecklistItem {
  const value = raw === null ? "" : normalizeText(raw);
  const base = { id: field, label: FIELD_LABELS[field], target: { kind: "field", field } } as const;
  if (!value) return { ...base, state: "missing", message: `${FIELD_LABELS[field]} zorunludur.` };

  const draft = { [field]: value } as Partial<ProductDraft> as ProductDraft;
  let message = checkProductSubmission(draft)[field] ?? null;
  if (!message && field in PRODUCT_TEXT_LIMITS) {
    const { max } = PRODUCT_TEXT_LIMITS[field as keyof typeof PRODUCT_TEXT_LIMITS];
    if ([...value].length > max)
      message = `${FIELD_LABELS[field]} en fazla ${max} karakter olabilir.`;
  }
  if (!message && field === "slug" && [...value].length <= SLUG_LIMITS.max) {
    if (!SLUG_PATTERN.test(value)) message = SLUG_FORMAT_ERROR;
  }
  return message
    ? { ...base, state: "invalid", message }
    : { ...base, state: "done", message: null };
}

/** En az bir çalışan Canlı Demo ya da mağaza bağlantısı (AC-1.2.2-01, B-15). */
function checkLinks(input: ChecklistInput): ChecklistItem {
  const base = {
    id: "links",
    label: "Çalışan demo ya da mağaza bağlantısı",
    target: { kind: "page", href: `/products/${input.productId}/links` },
  } as const;
  if (input.links === null) {
    return { ...base, state: "pending", message: CHECKLIST_MESSAGES.linksUnavailable };
  }
  const checked = input.links.filter((link) => isCheckedLinkType(link.link_type));
  if (checked.some((link) => link.check_status === "ok")) {
    return { ...base, state: "done", message: null };
  }
  if (checked.some((link) => link.check_status === null)) {
    return { ...base, state: "pending", message: CHECKLIST_MESSAGES.linkPending };
  }
  if (checked.length > 0)
    return { ...base, state: "invalid", message: CHECKLIST_MESSAGES.linkFailed };
  return { ...base, state: "missing", message: CHECKLIST_MESSAGES.linkMissing };
}

/** Kapak zorunlu, galeride en az 2 görsel (AC-1.2.1-01, AC-1.2.1-05). Yükleme sürerken bekler. */
function checkImages(input: ChecklistInput): ChecklistItem[] {
  const target = { kind: "section", id: IMAGES_ANCHOR } as const;
  const images = input.images ?? [];
  const hasCover = images.some((image) => image.kind === "cover");
  const gallery = images.filter((image) => image.kind === "gallery").length;

  const item = (id: string, label: string, done: boolean, missing: string): ChecklistItem => {
    if (input.images === null) {
      return { id, label, target, state: "pending", message: CHECKLIST_MESSAGES.imagesUnavailable };
    }
    if (done) return { id, label, target, state: "done", message: null };
    if (input.imagesUploading) {
      return { id, label, target, state: "pending", message: CHECKLIST_MESSAGES.imagesUploading };
    }
    return { id, label, target, state: "missing", message: missing };
  };

  return [
    item("cover", "Kapak görseli", hasCover, IMAGE_MESSAGES.coverMissing),
    item(
      "gallery",
      `En az ${GALLERY_LIMITS.min} galeri görseli`,
      gallery >= GALLERY_LIMITS.min,
      `En az ${GALLERY_LIMITS.min} galeri görseli ekleyin (${GALLERY_LIMITS.min - gallery} eksik).`,
    ),
  ];
}

/**
 * Kaynak "Partner projesi" ise partner seçilmiş olmalı (PO, 7 Ara). Başka kaynakta madde listede
 * yer almaz (`null`).
 */
function checkPartner(input: ChecklistInput): ChecklistItem | null {
  const source = input.fields.source === null ? "" : normalizeText(input.fields.source);
  if (source !== PARTNER_SOURCE) return null;
  const item = checkField("partner_id", input.fields.partner_id);
  return item.state === "missing" ? { ...item, message: CHECKLIST_MESSAGES.partnerMissing } : item;
}

/**
 * En az 1 üye ve tüm üyelerin proje rolü seçilmiş (PO, 7 Ara · AC-1.3.1-02). Üye yoksa ekip
 * sayfasında "Üye ekle" vurgulanır; rol eksikse ekip sayfasına gidilir.
 */
function checkMembers(input: ChecklistInput): ChecklistItem {
  const teamHref = `/products/${input.productId}/team`;
  const label = "Ürün ekibi ve proje rolleri";
  if (input.team === null) {
    return {
      id: "members",
      label,
      target: { kind: "page", href: teamHref },
      state: "pending",
      message: CHECKLIST_MESSAGES.teamUnavailable,
    };
  }
  const { memberCount, missingRoleCount } = input.team;
  if (memberCount < 1) {
    const href = `${teamHref}?${TEAM_FOCUS_PARAM.name}=${TEAM_FOCUS_PARAM.value}`;
    return {
      id: "members",
      label,
      target: { kind: "page", href },
      state: "missing",
      message: CHECKLIST_MESSAGES.memberMissing,
    };
  }
  const base = { id: "members", label, target: { kind: "page", href: teamHref } } as const;
  return missingRoleCount > 0
    ? { ...base, state: "missing", message: missingRoleMessage(missingRoleCount) }
    : { ...base, state: "done", message: null };
}

/**
 * Kontrol listesi (AC-1.5.1-01): form alanları (partner, kaynağa göre), bağlantı, görseller ve
 * ürün ekibi, bu sırayla.
 */
export function buildSubmissionChecklist(input: ChecklistInput): ChecklistItem[] {
  const partner = checkPartner(input);
  return [
    ...REQUIRED_FIELDS.map((field) => checkField(field, input.fields[field])),
    ...(partner ? [partner] : []),
    checkLinks(input),
    ...checkImages(input),
    checkMembers(input),
  ];
}

/** Gönderilebilir mi (AC-1.5.2-01): yalnızca tüm maddeler tamamsa. */
export function isSubmittable(items: readonly ChecklistItem[]): boolean {
  return items.every((item) => item.state === "done");
}

/**
 * "İncelemeye Gönder" sonucu (T-014). Gönderim engellenirse eksik ya da hatalı maddeler (`failed`)
 * ve form alanlarının hataları (`fieldErrors`, kırmızı çerçeve · AC-1.5.2-02) döner.
 */
export type SubmitProductState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Partial<Record<ChecklistField, string>>;
  failed?: Pick<ChecklistItem, "id" | "label" | "message">[];
  /**
   * Gönderimde yeniden kontrol edilen bağlantıların güncel sonuçları. Ekrandaki liste bunlarla
   * güncellenir: son kontrolde ulaşılamayan bağlantı "Tamam" kalmaz (Tech Lead bulgusu, 8 Ara).
   */
  links?: ChecklistLink[];
};

/** Gönderim formunun gizli alanları: ürün kimliği ve kayıtlı sürüm (`updated_at`). */
export const SUBMISSION_VERSION_FIELDS = { id: "product_id", updatedAt: "updated_at" } as const;

/** Formdan okunan liste alanları (canlı liste için; değerler kırpılmadan gelir). */
export function readChecklistFields(formData: FormData): Record<ChecklistField, string | null> {
  return Object.fromEntries(
    CHECKLIST_FIELDS.map((field) => {
      const raw = formData.get(field);
      return [field, typeof raw === "string" ? raw : null];
    }),
  ) as Record<ChecklistField, string | null>;
}
