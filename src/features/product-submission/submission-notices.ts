/**
 * Gönderim ve geri çekme sonrası sayfada gösterilen bilgi (T-014). Action başarıdan ya da
 * çakışmadan sonra ürün sayfasına `?notice=<kod>` ile yönlendirir; sayfa güncel durumu yeniden
 * okur ve mesajı gösterir. Bilinmeyen kod yok sayılır.
 */
export const SUBMISSION_NOTICE_PARAM = "notice";

export const SUBMISSION_NOTICES = {
  /** AC-1.5.2-03 */
  submitted: {
    tone: "success",
    text: "Ürün incelemeye gönderildi. Program Ekibi'nin kararını bekleyin; gerekirse başvuruyu geri çekebilirsiniz.",
  },
  /** submit_product null döndü: durum ya da sürüm bu arada değişti. */
  submit_stale: {
    tone: "warning",
    text: "Ürün bu arada değişti; güncel hâli yüklendi. Kontrol edip tekrar göndermeyi deneyin.",
  },
  /** AC-1.5.2-05 */
  withdrawn: {
    tone: "success",
    text: "Başvuru geri çekildi ve inceleme kuyruğundan çıktı. Ürün düzenlemeye açık; düzenleyip tekrar gönderebilirsiniz.",
  },
  /** AC-1.5.2-06: withdraw_product_submission null döndü. */
  withdraw_stale: {
    tone: "warning",
    text: "Başvuru bu arada sonuçlandı ya da durumu değişti; geri çekilmedi. Güncel durum yüklendi.",
  },
} as const;

export type SubmissionNoticeCode = keyof typeof SUBMISSION_NOTICES;

export function parseSubmissionNotice(value: unknown): SubmissionNoticeCode | null {
  return typeof value === "string" && Object.hasOwn(SUBMISSION_NOTICES, value)
    ? (value as SubmissionNoticeCode)
    : null;
}

export function productNoticePath(productId: string, notice: SubmissionNoticeCode): string {
  return `/products/${productId}?${SUBMISSION_NOTICE_PARAM}=${notice}`;
}
