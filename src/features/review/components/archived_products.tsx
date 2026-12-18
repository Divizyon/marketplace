import { connection } from "next/server";
import { AppIcon } from "@/shared/product-card/AppIcon";
import badge from "@/shared/ui/badge.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { unarchive_product } from "../actions";
import { list_archived_products } from "../queries";
import { ArchiveProductDialog } from "./archive_product_dialog";
import { OwnTeamBadge, OwnTeamNotice } from "./own_team_notice";
import styles from "./product_list.module.css";
import { own_team_notice_id, product_display_name, ProductSummary } from "./published_products";

export async function ArchivedProducts() {
  await connection();
  const result = await list_archived_products();
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.length === 0) return <p className={ui.muted}>Arşivde ürün yok.</p>;

  return (
    <ul className={styles.list}>
      {result.data.map((product) => {
        // PO 10 Ara: kendi ekibinin ürünü için "Yayına Al" pasif.
        const reason_id = product.is_own_team ? own_team_notice_id(product) : null;
        return (
          <li className={styles.row} key={product.id}>
            <AppIcon name={product_display_name(product)} size="sm" className={styles.icon} />
            <ProductSummary product={product} />
            {product.is_own_team ? (
              <div className={badge.badges}>
                <OwnTeamBadge />
              </div>
            ) : null}
            <div className={styles.actions}>
              <ArchiveProductDialog
                mode="unarchive"
                product_name={product_display_name(product)}
                status="archived"
                action={unarchive_product.bind(null, product.id, product.updated_at)}
                disabled_reason_id={reason_id}
              />
            </div>
            {reason_id ? <OwnTeamNotice id={reason_id} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
