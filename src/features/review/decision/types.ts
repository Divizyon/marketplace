import type { FormState } from "@/shared/result";
import { OWN_TEAM_PRODUCT } from "../own_team";

/**
 * Program Ekibi kararı (T-020 onay · T-021 ret) form durumu.
 *  - `stale`: başvuru ya da revizyon artık incelemeye açık değil (durum ya da sürüm değişti, ya da
 *    yetki tutmadı); ekran güncel durumla yenilenmelidir.
 *  - `updated_at`: başarıda veritabanının döndürdüğü yeni sürüm metni.
 */
export type DecisionState = FormState & {
  stale?: boolean;
  updated_at?: string;
};

/** Form alan adları: `fieldErrors` anahtarları da bunlardır. */
export const DECISION_FIELDS = {
  partnerApproved: "partner_approved",
  reason: "reason",
  rejectedFields: "rejected_fields",
} as const;

// "use server" dosyası yalnızca async fonksiyon dışa açabildiği için mesajlar burada.
export const DECISION_MESSAGES = {
  invalidRequest: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin.",
  notFound: "Ürün bulunamadı.",
  stale: "Başvuru artık incelemeye açık değil. Sayfayı yenileyin.",
  forbidden: "Bu ürün için yayın veya geri çevirme yetkiniz yok.",
  ownTeamProduct: OWN_TEAM_PRODUCT,
  unauthenticated: "Oturumunuz sona ermiş. Yeniden giriş yapıp tekrar deneyin.",
  // Anahtar yoksa onay kapalıdır; RPC çağrılmaz (sözleşme · Anahtar).
  approvalUnavailable: "Yayın onayı şu anda kullanılamıyor.",
  noWorkingLink:
    "Canlı Demo, App Store ve Play Store bağlantılarından (Yeni Medya ve Animasyon'da tanıtım videosu dahil) hiçbiri şu an erişilebilir değil. Ürün yayımlanmadı.",
  partnerApprovalRequired: "Bu ürünün partneri var. Yayımlamak için partner onayını işaretleyin.",
  // 23514 iki nedeni ayırmaz: yayın koşulları (alan, görsel, bağlantı) ya da bağlantı kanıtı.
  notPublishable:
    "Ürün yayın koşullarını karşılamıyor ya da bağlantı doğrulaması geçersiz. Sayfayı yenileyip tekrar deneyin.",
  approveFailed: "Ürün şu an yayımlanamadı. Biraz sonra tekrar deneyin.",
  reasonTooShort: "Gerekçe en az 20 karakter olmalı.",
  rejectedFieldsInvalid: "İşaretlenen alanlar geçersiz.",
  rejectInvalid: "Gerekçe ya da işaretlenen alanlar geçersiz.",
  rejectFailed: "Geri çevirme şu an kaydedilemedi. Biraz sonra tekrar deneyin.",
  // İstek sunucuya ulaşmadan düştüğünde istemcide gösterilir (TS-F2.3-006 · AC-2.3.1-03).
  approveNetwork: "Yayımlanamadı. Bağlantınızı kontrol edip tekrar deneyin.",
  rejectNetwork: "Geri çevrilemedi. Bağlantınızı kontrol edip tekrar deneyin.",
  unexpected: "İşlem şu an tamamlanamadı. Lütfen tekrar deneyin.",
} as const;
