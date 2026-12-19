/**
 * İncelemeye gönderim için eksik kontrol listesi (T-013 · US-1.5.1, AC-1.5.1-01…04). Saf modül:
 * ekranda canlı liste (form değerleri o anki hâliyle) ve sunucuda gönderim kontrolü (T-014 ·
 * AC-1.5.2-02, kayıtlı veriyle) aynı kuralları kullanır.
 *
 * Partner yayın onayı ürün ekibinin listesinde hiç olmaz (yayımlama adımındadır · AC-2.3.1-01).
 * Kaynak "Sprint case" ise sprint zorunludur (AC-1.5.1-01; PO 10 Ara, divizyon-veri #189). 7 Ara
 * kararındaki "sprint listede yok" kuralı bu kararla kalktı.
 * Teknoloji etiketleri, olgunluk ve destek e-postası isteğe bağlıdır; eksik sayılmaz.
 * Kaynak "Partner projesi" ise partner zorunludur; ekipte en az 1 üye olmalı ve tüm üyelerin proje
 * rolü seçilmiş olmalı (PO, 7 Ara · AC-1.3.1-02). Ürün Sahibi'nin tek başına olması yeter.
 *
 * Birime göre (T-157): seçili kategorinin birimi Yazılım değilse Platform maddesi listede olmaz;
 * Yeni Medya ve Animasyon'da demo/mağaza bağlantısı hiç yoksa geçerli tanıtım videosu bağlantı
 * maddesini karşılar; bağlantı varsa (çalışmasa da) karar bağlantınındır.
 * Birimi bilinmeyen kategori Yazılım sayılır (`shared/units/units.ts` · effectiveUnit).
 *
 * Ürün ekibi (düzenleme, gönderim) ve Program Ekibi (önizleme, inceleme) aynı değerlendirmeyi
 * kullanır (T-058). Forma özel parçalar `features/product-submission/submission-checklist.ts`'te.
 */
import type { LinkCheckStatus } from "@/shared/link-check/types";
import {
  checkProductSubmission,
  PRODUCT_TEXT_LIMITS,
  type ProductDraft,
  SLUG_FORMAT_ERROR,
  SLUG_LIMITS,
  SLUG_PATTERN,
} from "./fields";
import { COVER_MISSING_MESSAGE, GALLERY_LIMITS } from "./images";
import { isCheckedLinkType, type LinkType, parseVideoUrl } from "./links";
import { normalizeText } from "@/shared/text";
import { acceptsVideoAsLink, requiresPlatform } from "@/shared/units/units";

/** Her zaman zorunlu form alanları; sırası ekrandaki sıradır. */
const REQUIRED_FIELDS = [
  "name",
  "summary",
  "description",
  "category",
  "platforms",
  "source",
  "slug",
] as const satisfies readonly (keyof ProductDraft)[];

/** Listenin okuduğu form alanları: zorunlular ve koşullu zorunlu partner ve sprint. */
export const CHECKLIST_FIELDS = [
  ...REQUIRED_FIELDS,
  "partner_id",
  "sprint_id",
] as const satisfies readonly (keyof ProductDraft)[];

export type ChecklistField = (typeof CHECKLIST_FIELDS)[number];

const FIELD_LABELS: Record<ChecklistField, string> = {
  name: "Ad",
  summary: "Özet",
  description: "Açıklama",
  category: "Kategori",
  platforms: "Platform",
  source: "Kaynak",
  slug: "Sayfa adresi",
  partner_id: "Partner",
  sprint_id: "Sprint",
};

/**
 * Partneri zorunlu kılan kaynak kodu (`sources.code`, PO 7 Ara). Değer sözlükten gelir; dev'de
 * sözlük doldurulunca bu kodla eşleşmeli.
 */
export const PARTNER_SOURCE = "partner_project";

/**
 * Sprinti zorunlu kılan kaynak kodu (`sources.code`, dev'de doğrulandı · Tech Lead 10 Ara). DB
 * kuralıyla aynı: `submit_product` bu kaynakta boş sprinti reddeder (divizyon-veri #189).
 */
export const SPRINT_SOURCE = "sprint_case";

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
  /**
   * Seçili kategorinin birimi (`categories.unit`, T-157); verilmezse ya da bilinmiyorsa Yazılım
   * sayılır. Ekranda formdaki o anki kategoriden gelir: kategori değişince liste anında güncellenir.
   */
  unit?: string | null;
  /** Kayıtlı tanıtım videosu (T-157); Yeni Medya ve Animasyon'da bağlantı maddesini karşılayabilir. */
  video?: ChecklistVideo | null;
};

/**
 * Tanıtım videosu: kayıtlı adres ve (yalnız sunucuda, gönderim anında) erişim sonucu. Ekranda
 * `check_status` verilmez; geçerli biçimdeki video maddeyi karşılar, son söz gönderimdeki kontroldür.
 */
export type ChecklistVideo = { url: string | null; check_status?: LinkCheckStatus | null };

/** Bağlantı ve kontrol sonucu (`ProductLink`'in `link_type` ve `check_status` alanları). */
export type ChecklistLink = { link_type: LinkType; check_status: LinkCheckStatus | null };

/** Ürün ekibinin özeti: üye sayısı ve proje rolü seçilmemiş üye sayısı. */
export type TeamSummary = { memberCount: number; missingRoleCount: number };

export const CHECKLIST_MESSAGES = {
  linkMissing: "Canlı demo, App Store ya da Google Play bağlantısı ekleyin.",
  linkOrVideoMissing:
    "Canlı demo, App Store ya da Google Play bağlantısı ya da YouTube, Loom veya Vimeo tanıtım videosu ekleyin.",
  videoFailed: "Tanıtım videosuna ulaşılamadı. Adresi düzeltin ya da tekrar kontrol edin.",
  linkPending: "Bağlantı kontrolü henüz sonuçlanmadı. Bağlantılar sayfasından kontrol edin.",
  linkFailed:
    "Canlı demo ya da mağaza bağlantısına ulaşılamadı. Adresi düzeltin ya da tekrar kontrol edin.",
  imagesUploading: "Görseller yükleniyor; yükleme bitince kontrol edilecek.",
  imagesUnavailable: "Görseller şu an okunamadı. Sayfayı yenileyip tekrar deneyin.",
  linksUnavailable: "Bağlantılar şu an okunamadı. Sayfayı yenileyip tekrar deneyin.",
  teamUnavailable: "Ürün ekibi şu an okunamadı. Sayfayı yenileyip tekrar deneyin.",
  memberMissing: "Ürün ekibine en az bir üye ekleyin.",
  partnerMissing: "Kaynak “Partner projesi” seçildiğinde partner zorunludur.",
  sprintMissing: "Kaynak “Sprint case” seçildiğinde sprint zorunludur.",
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
function checkField(field: ChecklistField, raw: string | null | undefined): ChecklistItem {
  const value = raw == null ? "" : normalizeText(raw);
  const base = { id: field, label: FIELD_LABELS[field], target: { kind: "field", field } } as const;
  if (!value) {
    return {
      ...base,
      state: "missing",
      message:
        field === "platforms" ? "En az bir platform seçin." : `${FIELD_LABELS[field]} zorunludur.`,
    };
  }

  const draft = (field === "platforms"
    ? { platforms: value.split(",").filter(Boolean) }
    : { [field]: value }) as Partial<ProductDraft> as ProductDraft;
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

/** Bağlantı maddesinin etiketi; Yeni Medya ve Animasyon'da tanıtım videosu da sayılır (T-157). */
export function linkChecklistLabel(unit: string | null | undefined): string {
  return acceptsVideoAsLink(unit)
    ? "Çalışan demo, mağaza bağlantısı ya da tanıtım videosu"
    : "Çalışan demo ya da mağaza bağlantısı";
}

/**
 * En az bir çalışan Canlı Demo ya da mağaza bağlantısı (AC-1.2.2-01, B-15). Yeni Medya ve
 * Animasyon'da demo/mağaza bağlantısı hiç yoksa geçerli (YouTube, Loom, Vimeo) ve ulaşılabilir
 * tanıtım videosu da yeter (T-157, divizyon-veri `product_video_only_link`).
 */
function checkLinks(input: ChecklistInput): ChecklistItem {
  const videoAllowed = acceptsVideoAsLink(input.unit);
  const base = {
    id: "links",
    label: linkChecklistLabel(input.unit),
    target: { kind: "page", href: `/products/${input.productId}/links` },
  } as const;
  if (input.links === null) {
    return { ...base, state: "pending", message: CHECKLIST_MESSAGES.linksUnavailable };
  }
  // Demo ya da mağaza bağlantısı varsa karar onundur: video yerine geçmez (DB
  // `product_video_only_link`; kanıt bu bağlantı için alınır).
  const checked = input.links.filter((link) => isCheckedLinkType(link.link_type));
  if (checked.some((link) => link.check_status === "ok")) {
    return { ...base, state: "done", message: null };
  }
  if (checked.some((link) => link.check_status === null)) {
    return { ...base, state: "pending", message: CHECKLIST_MESSAGES.linkPending };
  }
  if (checked.length > 0) {
    return { ...base, state: "invalid", message: CHECKLIST_MESSAGES.linkFailed };
  }
  // Birincil bağlantı yok: Yeni Medya ve Animasyon'da geçerli video yeter (T-157).
  const video = videoAllowed && input.video?.url ? input.video : null;
  if (video?.url && parseVideoUrl(video.url) !== null) {
    return video.check_status === "failed"
      ? { ...base, state: "invalid", message: CHECKLIST_MESSAGES.videoFailed }
      : { ...base, state: "done", message: null };
  }
  const message = videoAllowed
    ? CHECKLIST_MESSAGES.linkOrVideoMissing
    : CHECKLIST_MESSAGES.linkMissing;
  return { ...base, state: "missing", message };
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
    item("cover", "Kapak görseli", hasCover, COVER_MISSING_MESSAGE),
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
 * Kaynak "Sprint case" ise sprint seçilmiş olmalı (AC-1.5.1-01). Başka kaynakta madde listede yer
 * almaz (`null`). Sprintin başlamış olması formdaki listeyle ve DB'de (`assert_started_sprint`)
 * denetlenir; burada yalnız seçim aranır. Değer formdan metin, kayıttan sayı olarak gelir.
 */
function checkSprint(input: ChecklistInput): ChecklistItem | null {
  const source = input.fields.source === null ? "" : normalizeText(input.fields.source);
  if (source !== SPRINT_SOURCE) return null;
  const raw = input.fields.sprint_id;
  const value = raw == null ? "" : normalizeText(raw);
  const base = {
    id: "sprint_id",
    label: FIELD_LABELS.sprint_id,
    target: { kind: "field", field: "sprint_id" },
  } as const;
  return value
    ? { ...base, state: "done", message: null }
    : { ...base, state: "missing", message: CHECKLIST_MESSAGES.sprintMissing };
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
 * Kontrol listesi (AC-1.5.1-01): form alanları (partner ve sprint, kaynağa göre; platform birime
 * göre · T-157), bağlantı, görseller ve ürün ekibi, bu sırayla.
 */
export function buildSubmissionChecklist(input: ChecklistInput): ChecklistItem[] {
  const partner = checkPartner(input);
  const sprint = checkSprint(input);
  const fields = REQUIRED_FIELDS.filter(
    (field) => field !== "platforms" || requiresPlatform(input.unit),
  );
  return [
    ...fields.map((field) => checkField(field, input.fields[field])),
    ...(partner ? [partner] : []),
    ...(sprint ? [sprint] : []),
    checkLinks(input),
    ...checkImages(input),
    checkMembers(input),
  ];
}

/** Gönderilebilir mi (AC-1.5.2-01): yalnızca tüm maddeler tamamsa. */
export function isSubmittable(items: readonly ChecklistItem[]): boolean {
  return items.every((item) => item.state === "done");
}
