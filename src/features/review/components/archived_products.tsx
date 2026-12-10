import { connection } from "next/server";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { unarchive_product } from "../actions";
import { list_archived_products } from "../queries";
import { ArchiveProductDialog } from "./archive_product_dialog";
import { OwnTeamBadge, OwnTeamNotice } from "./own_team_notice";
import { own_team_notice_id, product_display_name, ProductSummary } from "./published_products";

export async function ArchivedProducts() {
  await connection();
  const result = await list_archived_products();
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.length === 0) return <p className="muted">Arşivde ürün yok.</p>;

  return (
    <ul className="stack">
      {result.data.map((product) => {
        // PO 10 Ara: kendi ekibinin ürünü için "Yayına Al" pasif.
        const reason_id = product.is_own_team ? own_team_notice_id(product) : null;
        return (
          <li className="card" key={product.id}>
            <div className="stack">
              <ProductSummary product={product} />
              {product.is_own_team ? (
                <div>
                  <OwnTeamBadge />
                </div>
              ) : null}
              <div>
                <ArchiveProductDialog
                  mode="unarchive"
                  product_name={product_display_name(product)}
                  status="archived"
                  action={unarchive_product.bind(null, product.id, product.updated_at)}
                  disabled_reason_id={reason_id}
                />
              </div>
              {reason_id ? <OwnTeamNotice id={reason_id} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
