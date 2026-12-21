import Link from "next/link";
import { connection } from "next/server";
import { formatDate } from "@/shared/format";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { AppIcon } from "@/shared/product-card/AppIcon";
import badge from "@/shared/ui/badge.module.css";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { ListSearch } from "@/shared/ui/ListSearch";
import ui from "@/shared/ui/layout.module.css";
import { archive_product, unpublish_product } from "../actions";
import { archiveManagedProductAction } from "../past-products/actions";
import { listManagedProducts } from "../past-products/queries";
import { formatDateTime } from "../republish/format";
import { count_published_products, list_published_products, PUBLISHED_PAGE_SIZE } from "../queries";
import type { ArchivedProduct } from "../types";
import { ArchiveProductDialog } from "./archive_product_dialog";
import { OwnTeamBadge, OwnTeamNotice } from "./own_team_notice";
import { Pager, page_count } from "./pager";
import styles from "./product_list.module.css";
import { UnpublishProductDialog } from "./unpublish_product_dialog";

/** Kartın kendi ekibi açıklaması için sabit id (sunucu bileşeni; useId yok). */
export function own_team_notice_id(product: ArchivedProduct) {
  return `own-team-${product.id}`;
}

export function product_display_name(product: ArchivedProduct) {
  return product.name?.trim() || "Adsız ürün";
}

/** Yayındaki ve arşivdeki ürün kartlarının ortak bilgisi. */
export function ProductSummary({
  product,
  last_published_at,
}: {
  product: ArchivedProduct;
  last_published_at?: string | null;
}) {
  const product_name = product_display_name(product);
  return (
    <div className={ui.stack_tight}>
      {product.slug ? (
        <Link href={`/showcase/${encodeURIComponent(product.slug)}`} className={styles.name}>
          {product_name}
        </Link>
      ) : (
        <span className={styles.name}>{product_name}</span>
      )}
      <div className={ui.small}>
        <Link href={`/review/${product.id}`}>Geçmiş dönem ayarı</Link>
      </div>
      {product.published_at ? (
        <div className={`${ui.muted} ${ui.small}`}>
          {last_published_at === undefined ? "Yayın tarihi" : "İlk yayın"}{" "}
          <time dateTime={product.published_at}>{formatDate(product.published_at)}</time>
        </div>
      ) : null}
      {last_published_at ? (
        <div className={`${ui.muted} ${ui.small}`}>
          Son yayın <time dateTime={last_published_at}>{formatDateTime(last_published_at)}</time>
        </div>
      ) : null}
      {product.maturity ? (
        // Değer kümesini veritabanı kısıtı garanti eder; tipte string gelir.
        <div className={`${ui.muted} ${ui.small}`}>
          Olgunluk: {MATURITY_LABELS[product.maturity as Maturity]}
        </div>
      ) : null}
    </div>
  );
}

/** Bölüm başlığı: toplam, aramadayken sonuç sayısı. */
export function section_heading(title: string, count: number, q: string) {
  return `${title} (${q ? `${count} sonuç` : count})`;
}

/** Sayfadaki iki bölümün adres durumu: arama (`q`, `aq`) ve sayfa (`p`, `ap`). */
export type PublishedView = { q: string; aq: string; p: number; ap: number };

/** Mevcut durumu koruyup `change` alanlarını değiştirerek sayfa adresini üretir. */
export function published_href(
  view: PublishedView,
  change: Partial<PublishedView>,
  anchor: string,
) {
  const next = { ...view, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.aq) params.set("aq", next.aq);
  if (next.p > 1) params.set("p", String(next.p));
  if (next.ap > 1) params.set("ap", String(next.ap));
  return `/review/published${params.size ? `?${params}` : ""}#${anchor}`;
}

/** Aramada sonuç yoksa gösterilen metin. */
export function no_result_text(q: string) {
  return `“${q}” için sonuç bulunamadı.`;
}

const ARCHIVE_SCOPE_ERROR = "Ürün kapsamı okunamadı, sayfayı yenileyip tekrar dene.";

export async function PublishedProducts({
  q = "",
  aq = "",
  p = 1,
  ap = 1,
}: Partial<PublishedView> = {}) {
  await connection();
  const view = { q, aq, p, ap };
  // Toplam önce okunur: sayfa numarası son sayfaya çekilir, boş sayfa açılmaz.
  const counted = await count_published_products(q);
  const page = counted === null ? p : Math.min(p, page_count(counted, PUBLISHED_PAGE_SIZE));
  const [result, managed_result] = await Promise.all([
    list_published_products(q, page),
    listManagedProducts(),
  ]);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  const total = counted ?? result.data.length;

  const scope_known = managed_result.ok;
  const managed_ids = new Set(scope_known ? managed_result.data.map((m) => m.id) : []);

  const list = (
    <ul className={styles.list}>
      {result.data.map((product) => {
        const product_name = product_display_name(product);
        const reason_id = product.is_own_team ? own_team_notice_id(product) : null;
        const is_program_managed = managed_ids.has(product.id);
        return (
          <li className={styles.row} key={product.id}>
            <AppIcon name={product_display_name(product)} size="sm" className={styles.icon} />
            <ProductSummary product={product} last_published_at={product.last_published_at} />
            {product.maturity === "discontinued" || product.is_own_team ? (
              <div className={badge.badges}>
                {product.maturity === "discontinued" ? (
                  <span className={badge.badge}>Arşiv adayı</span>
                ) : null}
                {product.is_own_team ? <OwnTeamBadge /> : null}
              </div>
            ) : null}
            <div className={styles.actions}>
              <UnpublishProductDialog
                product_name={product_name}
                status="published"
                action={unpublish_product.bind(null, product.id, product.updated_at)}
                disabled_reason_id={reason_id}
              />
              {!scope_known ? (
                <Button variant="secondary" disabled title={ARCHIVE_SCOPE_ERROR}>
                  Arşivle
                </Button>
              ) : is_program_managed ? (
                <UnpublishProductDialog
                  mode="archive"
                  product_name={product_name}
                  status="published"
                  has_pending_revision={product.has_pending_revision}
                  action={archiveManagedProductAction.bind(null, product.id, product.updated_at)}
                  disabled_reason_id={reason_id}
                />
              ) : (
                <ArchiveProductDialog
                  mode="archive"
                  product_name={product_name}
                  status="published"
                  has_pending_revision={product.has_pending_revision}
                  action={archive_product.bind(null, product.id, product.updated_at)}
                  disabled_reason_id={reason_id}
                />
              )}
            </div>
            {reason_id ? <OwnTeamNotice id={reason_id} /> : null}
          </li>
        );
      })}
    </ul>
  );

  return (
    <section className={ui.stack} id="published" aria-labelledby="published-title">
      <h2 id="published-title">{section_heading("Yayındaki ürünler", total, q)}</h2>
      <ListSearch
        id="published-q"
        label="Yayındaki ürünlerde ara"
        value={q}
        action="/review/published"
        anchor="published"
        keep={{ aq: aq || undefined, ap: ap > 1 ? String(ap) : undefined }}
      />
      {!scope_known ? <ErrorMessage message={ARCHIVE_SCOPE_ERROR} /> : null}
      {result.data.length === 0 ? (
        <p className={ui.muted}>{q ? no_result_text(q) : "Yayında ürün yok."}</p>
      ) : (
        list
      )}
      <Pager
        page={page}
        total={total}
        page_size={PUBLISHED_PAGE_SIZE}
        label="Yayındaki ürünler sayfaları"
        href={(next) => published_href(view, { p: next }, "published")}
      />
    </section>
  );
}
