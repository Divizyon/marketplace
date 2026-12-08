import Link from "next/link";
import { connection } from "next/server";
import { formatDate } from "@/shared/format";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { unpublish_product } from "../actions";
import { list_published_products } from "../queries";
import { formatDateTime } from "../republish/format";
import { UnpublishProductDialog } from "./unpublish_product_dialog";

export async function PublishedProducts() {
  await connection();
  const result = await list_published_products();
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.length === 0) return <p className="muted">Yayında ürün yok.</p>;

  return (
    <ul className="stack">
      {result.data.map((product) => {
        const product_name = product.name?.trim() || "Adsız ürün";
        return (
          <li className="card" key={product.id}>
            <div className="stack">
              <div>
                {product.slug ? (
                  <Link href={`/showcase/${encodeURIComponent(product.slug)}`}>{product_name}</Link>
                ) : (
                  <span>{product_name}</span>
                )}
                {product.published_at ? (
                  <div className="muted">
                    İlk yayın{" "}
                    <time dateTime={product.published_at}>{formatDate(product.published_at)}</time>
                  </div>
                ) : null}
                {product.last_published_at ? (
                  <div className="muted">
                    Son yayın{" "}
                    <time dateTime={product.last_published_at}>
                      {formatDateTime(product.last_published_at)}
                    </time>
                  </div>
                ) : null}
              </div>
              <div>
                <UnpublishProductDialog
                  product_name={product_name}
                  status="published"
                  action={unpublish_product.bind(null, product.id, product.updated_at)}
                />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
