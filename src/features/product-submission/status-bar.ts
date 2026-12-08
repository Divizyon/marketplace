import type { ProductStatus } from "@/shared/product-status";

/** Düzenleme formunun sayfadaki çapası: "Düzenleyip Tekrar Gönder" buraya götürür (AC-2.4.2-02). */
export const FORM_ANCHOR = "urun-formu";

/** Ana akış (AC-2.4.1-01). Yayından Kaldırıldı ve Arşivlendi yan durumdur, akışta yer almaz. */
export const MAIN_FLOW = [
  "draft",
  "pending_review",
  "published",
] as const satisfies readonly ProductStatus[];

export type MainStage = (typeof MAIN_FLOW)[number];
export type SideStatus = Exclude<ProductStatus, MainStage>;
export type StageState = "done" | "active" | "upcoming";

export function isSideStatus(status: ProductStatus): status is SideStatus {
  return status === "unpublished" || status === "archived";
}

/** Aşamanın çubuktaki durumu. Yan durumdaki üründe ana akış geride kalmıştır, aktif aşama yoktur. */
export function stageState(status: ProductStatus, stage: MainStage): StageState {
  if (isSideStatus(status)) return "done";
  const current = MAIN_FLOW.indexOf(status);
  const index = MAIN_FLOW.indexOf(stage);
  if (index < current) return "done";
  return index === current ? "active" : "upcoming";
}

/**
 * Ret kararını verenin ekrandaki adı (AC-2.3.2-03 "kim"). Tek nokta: ad yoksa "Program Ekibi".
 * TODO(AC-2.3.2-03, Tech Lead kararı): Tech Lead'in ürün ekibine son ret kaydının
 * gerekçe/zaman/görünen adını döndüren dar veri sözleşmesi gelince `readLatestRejection` ona
 * geçecek; ad buradan (`actor_name`) eklenecek. Bugün sorgu ad okumaz, sonuç her zaman "Program Ekibi"dir.
 */
export function rejectionActorLabel(decision: {
  actor_id: string;
  actor_name?: string | null;
}): string {
  return decision.actor_name?.trim() || "Program Ekibi";
}

/**
 * Yayındaki üründe, ret kararından sonra onaylanmış bir revizyon varsa eski ret bayattır
 * ve gösterilmez. Karar zamanı bilinmeyen ret bayat sayılmaz.
 */
export function isRejectionStale(rejectedAt: string | null, approvedAt: string | null): boolean {
  if (!rejectedAt || !approvedAt) return false;
  return new Date(approvedAt).getTime() >= new Date(rejectedAt).getTime();
}
