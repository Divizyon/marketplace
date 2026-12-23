/** Ürünün dönemini değiştirme (T-092 · AC-6.3.1-03) mesajları; action ve form ortak kullanır. */
export const PERIOD_MESSAGES = {
  invalid: "Listeden bir dönem seçin.",
  no_access: "Ürünün dönemini değiştirme yetkiniz yok.",
  period_gone: "Seçilen dönem artık yok. Sayfayı yenileyip tekrar seçin.",
  changed: "Ürün başka bir oturumda değişti ya da silindi. Sayfayı yenileyip tekrar deneyin.",
  failed: "Dönem kaydedilemedi. Lütfen tekrar deneyin.",
  read_failed: "Ürünün dönemi şu an okunamıyor.",
  saved: "Dönem kaydedildi.",
  /** T-173: güncel dönemdeki ürün geçmiş dönem ürünü olamaz; her yazma yolu bu metni gösterir. */
  current_period_past: "Güncel dönemdeki ürün geçmiş dönem ürünü olarak işaretlenemez",
} as const;

/** Seçim listesinde dönemsiz seçenek (boş değer = dönemi boşalt). */
export const NO_PERIOD_LABEL = "Dönem yok";
