import Link from "next/link";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { buttonClass } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import badge from "@/shared/ui/badge.module.css";
import ui from "@/shared/ui/layout.module.css";
import panel from "@/shared/ui/panel.module.css";
import { unarchive_product, unpublish_product } from "../../actions";
import { ArchiveProductDialog } from "../../components/archive_product_dialog";
import { UnpublishProductDialog } from "../../components/unpublish_product_dialog";
import { archiveManagedProductAction, publishPastDraftAction } from "../actions";
import type { PastProductChecklistResult } from "../types";
import { PublishPastDraftButton } from "./PublishPastDraftButton";

/**
 * Geçmiş dönem ürünü durum ve yaşam döngüsü işlemleri (T-087 · AC-6.1.2-02/03):
 * - Yayında: 20 karakter gerekçe ve onayla Yayından Kaldır veya Arşivle (seçki uyarısı T-068 sonrası)
 * - Arşivlendi: Yayına Al
 * - Taslak / Yayından Kaldırıldı: İncelemesiz Yeniden Yayımla
 * Kayıt silinmez; hesapsız üyeler sayfasına (T-090) doğrudan bağlantı verir.
 */
export function PastProductLifecycleActions({
  product_id,
  product_name,
  status,
  is_past_period,
  updated_at,
  unpublish_reason,
  has_pending_revision = false,
  checklist,
}: {
  product_id: string;
  product_name: string;
  status: ProductStatus;
  is_past_period: boolean;
  updated_at: string;
  unpublish_reason: string | null;
  has_pending_revision?: boolean;
  checklist: PastProductChecklistResult;
}) {
  return (
    <section className={panel.card} aria-labelledby="past-lifecycle-title">
      <div className={ui.stack}>
        <div className={ui.row}>
          <h2 id="past-lifecycle-title">Yayın durumu</h2>
          <span
            className={
              status === "published"
                ? `${badge.badge} ${badge.accent}`
                : status === "unpublished"
                  ? `${badge.badge} ${badge.danger}`
                  : badge.badge
            }
          >
            {PRODUCT_STATUS_LABELS[status]}
          </span>
        </div>

        {status === "unpublished" && unpublish_reason ? (
          <Notice tone="info" title="Yayından kaldırma gerekçesi">
            <p>{unpublish_reason}</p>
          </Notice>
        ) : null}

        <div className={ui.row}>
          {status === "published" ? (
            <>
              <UnpublishProductDialog
                product_name={product_name}
                status={status}
                action={unpublish_product.bind(null, product_id, updated_at)}
              />
              <UnpublishProductDialog
                mode="archive"
                product_name={product_name}
                status={status}
                has_pending_revision={has_pending_revision}
                action={archiveManagedProductAction.bind(null, product_id, updated_at)}
              />
            </>
          ) : null}

          {status === "archived" ? (
            <ArchiveProductDialog
              mode="unarchive"
              product_name={product_name}
              status={status}
              action={unarchive_product.bind(null, product_id, updated_at)}
            />
          ) : null}

          {is_past_period && (status === "draft" || status === "unpublished") ? (
            <PublishPastDraftButton
              ready={checklist.ready}
              missing_labels={checklist.missing.map((m) => m.label)}
              action={publishPastDraftAction.bind(null, product_id, updated_at)}
            />
          ) : null}

          <Link
            href={`/review/past-products/${product_id}/guests`}
            className={buttonClass({ variant: "secondary" })}
          >
            Hesapsız üyeleri yönet
          </Link>
        </div>
      </div>
    </section>
  );
}
