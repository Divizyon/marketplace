import { connection } from "next/server";
import { AppIcon } from "@/shared/product-card/AppIcon";
import badge from "@/shared/ui/badge.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { ListSearch } from "@/shared/ui/ListSearch";
import ui from "@/shared/ui/layout.module.css";
import { unarchive_product } from "../actions";
import { count_archived_products, list_archived_products, PUBLISHED_PAGE_SIZE } from "../queries";
import { ArchiveProductDialog } from "./archive_product_dialog";
import { OwnTeamBadge, OwnTeamNotice } from "./own_team_notice";
import { Pager, page_count } from "./pager";
import styles from "./product_list.module.css";
import {
  no_result_text,
  published_href,
  type PublishedView,
  own_team_notice_id,
  product_display_name,
  ProductSummary,
  section_heading,
} from "./published_products";

export async function ArchivedProducts({
  q = "",
  aq = "",
  p = 1,
  ap = 1,
}: Partial<PublishedView> = {}) {
  await connection();
  const view = { q, aq, p, ap };
  // Arşiv bölümünün kendi arama değeri `aq`, sayfası `ap`; yayındaki bölümünki `q` ve `p` (adreste korunur).
  const counted = await count_archived_products(aq);
  const page = counted === null ? ap : Math.min(ap, page_count(counted, PUBLISHED_PAGE_SIZE));
  const result = await list_archived_products(aq, page);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  const total = counted ?? result.data.length;

  const list = (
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

  return (
    <section className={ui.stack} id="archived" aria-labelledby="archived-title">
      <h2 id="archived-title">{section_heading("Arşivlenmiş ürünler", total, aq)}</h2>
      <ListSearch
        id="archived-q"
        name="aq"
        label="Arşivde ara"
        value={aq}
        action="/review/published"
        anchor="archived"
        keep={{ q: q || undefined, p: p > 1 ? String(p) : undefined }}
      />
      {result.data.length === 0 ? (
        <p className={ui.muted}>{aq ? no_result_text(aq) : "Arşivde ürün yok."}</p>
      ) : (
        list
      )}
      <Pager
        page={page}
        total={total}
        page_size={PUBLISHED_PAGE_SIZE}
        label="Arşivlenmiş ürünler sayfaları"
        href={(next) => published_href(view, { ap: next }, "archived")}
      />
    </section>
  );
}
