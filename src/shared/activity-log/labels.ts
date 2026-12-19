import { MATURITY_LABELS, PRODUCT_STATUS_LABELS } from "@/shared/product-status";

/**
 * `marketplace.activity_log.action` değerlerinin Türkçe karşılıkları
 * (divizyon-veri `activity_log_action_check`, 30 işlem).
 */
export const ACTIVITY_ACTION_LABELS: Record<string, string> = {
  // Ürün durumu
  created: "Oluşturuldu",
  submitted: "İncelemeye gönderildi",
  withdrawn: "İncelemeden çekildi",
  published: "Yayımlandı",
  rejected: "Geri çevrildi",
  unpublished: "Yayından kaldırıldı",
  archived: "Arşivlendi",
  unarchived: "Arşivden çıkarıldı",
  deleted: "Taslak silindi",
  // Revizyon
  revision_submitted: "Güncelleme incelemeye gönderildi",
  revision_withdrawn: "Güncelleme geri çekildi",
  revision_approved: "Güncelleme onaylandı",
  revision_rejected: "Güncelleme geri çevrildi",
  // İncelemesiz güncelleme
  maturity_changed: "Olgunluk seviyesi değişti",
  member_role_changed: "Üye rolü değişti",
  past_period_changed: "Geçmiş dönem işareti değişti",
  team_changed: "Ekip değişti",
  sprint_changed: "Sprint değişti",
  period_changed: "Dönem değişti",
  product_updated: "Ürün alanları güncellendi",
  editors_pick_changed: "Editörün seçimi değişti",
  // Ürün ekibi ve hesapsız üyeler
  member_added: "Üye eklendi",
  member_removed: "Üye çıkarıldı",
  member_left: "Üye ayrıldı",
  ownership_transferred: "Sahiplik devredildi",
  ownership_transfer_reverted: "Sahiplik devri geri alındı",
  guest_member_added: "Hesapsız üye eklendi",
  guest_member_updated: "Hesapsız üye güncellendi",
  guest_member_removed: "Hesapsız üye çıkarıldı",
  guest_member_visibility_changed: "Hesapsız üye ad görünürlüğü değişti",
};

/** Ürün ve işlem detaylarındaki alan anahtarlarının Türkçe karşılıkları. */
export const ACTIVITY_FIELD_LABELS: Record<string, string> = {
  name: "Ad",
  summary: "Özet",
  description: "Açıklama",
  category: "Kategori",
  platform: "Platform",
  platforms: "Platformlar",
  source: "Kaynak",
  slug: "Sayfa adresi",
  partner_id: "Partner",
  support_email: "Destek e-postası",
  maturity: "Olgunluk seviyesi",
  video_url: "Tanıtım videosu",
  sprint_id: "Sprint",
  sprint: "Sprint",
  period_id: "Dönem",
  period: "Dönem",
  team_id: "Ekip",
  team: "Ekip",
  technologies: "Teknolojiler",
  images: "Görseller",
  links: "Bağlantılar",
  full_name: "Ad soyad",
  project_role: "Proje rolü",
  past_period: "Geçmiş dönem işareti",
  show_name_in_showcase: "Vitrinde ad görünürlüğü",
};

export const UNKNOWN_ACTION_LABEL = "İşlem kaydı";

/** Ham anahtar göstermez; tanımlı olmayan işlem kodu için genel Türkçe etiket döner. */
export function getActionLabel(action: string): string {
  return ACTIVITY_ACTION_LABELS[action] ?? UNKNOWN_ACTION_LABEL;
}

/** Ham anahtar göstermez; tanımlı olmayan alan adı için genel Türkçe etiket döner. */
export function getFieldLabel(field: string): string {
  return ACTIVITY_FIELD_LABELS[field] ?? "Alan";
}

export function getStatusLabel(code: string): string {
  return (PRODUCT_STATUS_LABELS as Record<string, string>)[code] ?? code;
}

export function getMaturityLabel(code: string): string {
  return (MATURITY_LABELS as Record<string, string>)[code] ?? code;
}
