import { GALLERY_LIMITS } from "@/shared/product-rules/images";
import {
  CHECKLIST_FIELDS,
  CHECKLIST_MESSAGES,
  type ChecklistItem,
  type ChecklistState,
} from "@/shared/product-rules/submission-checklist";

/**
 * Program Ekibi ekranındaki kontrol listesi maddesi: yalnızca ad, durum ve mesaj. Ürün ekibine özel
 * düzenleme hedefi (`target`: `/products/…`, `?focus=team`, görsel bölümü çapası) bilinçli olarak
 * YOKTUR; sunucuda atılır ve istemciye gitmez.
 */
export type ReviewChecklistItem = {
  id: string;
  label: string;
  state: ChecklistState;
  /** Tamamsa `null`. */
  message: string | null;
};

/** Mesajı nötr metne çevirmek için gereken sayılar (ortak mesajlar talimat içerir). */
export type ReviewChecklistContext = {
  galleryCount: number;
  missingRoleCount: number;
};

export const REVIEW_CHECKLIST_MESSAGES = {
  linkMissing: "Canlı demo ya da mağaza bağlantısı yok.",
  linkPending: "Bağlantı kontrolü henüz sonuçlanmadı.",
  linkFailed: "Canlı demo ya da mağaza bağlantısına ulaşılamadı.",
  // Yeni Medya ve Animasyon (T-157): tanıtım videosu da maddeyi karşılar.
  linkOrVideoMissing: "Canlı demo, mağaza bağlantısı ya da tanıtım videosu yok.",
  videoFailed: "Tanıtım videosuna ulaşılamadı.",
  linksUnavailable: "Bağlantılar okunamadı.",
  coverMissing: "Kapak görseli yok.",
  imagesUnavailable: "Görseller okunamadı.",
  teamUnavailable: "Ürün ekibi okunamadı.",
  memberMissing: "Ürün ekibinde üye yok.",
} as const;

export function galleryMissingMessage(count: number): string {
  return `Galeride ${count} görsel var, en az ${GALLERY_LIMITS.min} gerekli.`;
}

export function missingRoleReviewMessage(count: number): string {
  return `${count} üyenin proje rolü seçilmemiş.`;
}

const FIELD_IDS: ReadonlySet<string> = new Set(CHECKLIST_FIELDS);

/**
 * Ortak maddenin mesajı Program Ekibi için. Alan maddelerinin mesajları ("Ad zorunludur.", "Özet en
 * az 20 karakter olmalı.") olduğu gibi kalır. Bağlantı, görsel ve ekip mesajları ürün ekibine talimat
 * verdiği için ("ekleyin", "sayfasından seçin") durum bildiren nötr metinle değiştirilir. Tanınmayan
 * madde için mesaj gösterilmez: talimat sızmaz.
 */
function reviewMessage(item: ChecklistItem, context: ReviewChecklistContext): string | null {
  if (item.state === "done") return null;
  if (FIELD_IDS.has(item.id)) return item.message;

  switch (item.id) {
    case "links":
      if (item.state === "missing") {
        return item.message === CHECKLIST_MESSAGES.linkOrVideoMissing
          ? REVIEW_CHECKLIST_MESSAGES.linkOrVideoMissing
          : REVIEW_CHECKLIST_MESSAGES.linkMissing;
      }
      if (item.state === "invalid") {
        return item.message === CHECKLIST_MESSAGES.videoFailed
          ? REVIEW_CHECKLIST_MESSAGES.videoFailed
          : REVIEW_CHECKLIST_MESSAGES.linkFailed;
      }
      return item.message === CHECKLIST_MESSAGES.linksUnavailable
        ? REVIEW_CHECKLIST_MESSAGES.linksUnavailable
        : REVIEW_CHECKLIST_MESSAGES.linkPending;
    case "cover":
      return item.state === "pending"
        ? REVIEW_CHECKLIST_MESSAGES.imagesUnavailable
        : REVIEW_CHECKLIST_MESSAGES.coverMissing;
    case "gallery":
      return item.state === "pending"
        ? REVIEW_CHECKLIST_MESSAGES.imagesUnavailable
        : galleryMissingMessage(context.galleryCount);
    case "members":
      if (item.state === "pending") return REVIEW_CHECKLIST_MESSAGES.teamUnavailable;
      return context.missingRoleCount > 0
        ? missingRoleReviewMessage(context.missingRoleCount)
        : REVIEW_CHECKLIST_MESSAGES.memberMissing;
    default:
      return null;
  }
}

/** Ortak kontrol listesini Program Ekibi görünümüne çevirir (saf fonksiyon). */
export function toReviewChecklist(
  items: readonly ChecklistItem[],
  context: ReviewChecklistContext,
): ReviewChecklistItem[] {
  return items.map((item) => ({
    id: item.id,
    label: item.label,
    state: item.state,
    message: reviewMessage(item, context),
  }));
}
