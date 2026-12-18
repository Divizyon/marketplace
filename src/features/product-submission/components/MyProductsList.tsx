import Link from "next/link";
import type { CSSProperties } from "react";
import { ChevronRight, PackagePlus, Plus } from "lucide-react";
import { formatDate } from "@/shared/format";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { buttonClass } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import layout from "@/shared/ui/layout.module.css";
import { getPageCount, type ListParams } from "../my-products";
import type { MyProduct } from "../types";
import styles from "./MyProductsList.module.css";

type Props = {
  items: MyProduct[];
  total: number;
  canCreate: boolean;
  deleted?: boolean;
} & ListParams;

function href({ status, page }: ListParams): string {
  const q = new URLSearchParams();
  if (status) q.set("durum", status);
  if (page > 1) q.set("sayfa", String(page));
  const s = q.toString();
  return s ? `/products?${s}` : "/products";
}

/**
 * AC-1.1.1-09: yalnızca oluşturma yetkisi olana görünür (karar sayfada, lib/auth); liste boş ya da
 * dolu olması fark etmez. Ekrandaki tek "Yeni Ürün Oluştur" bağlantısı budur.
 */
function NewProductLink({ canCreate }: { canCreate: boolean }) {
  if (!canCreate) return null;
  return (
    <Link href="/products/new" className={buttonClass({ variant: "primary" })}>
      <Plus size={18} strokeWidth={2.5} aria-hidden />
      Yeni Ürün Oluştur
    </Link>
  );
}

const nameId = (id: string) => `product-${id}-name`;

/** Durum hapının tonu: yayında yeşil, incelemede amber, kaldırılmış kırmızı, gerisi nötr. */
const STATUS_TONE: Record<ProductStatus, string> = {
  draft: styles.pill,
  pending_review: `${styles.pill} ${styles.pill_accent}`,
  published: `${styles.pill} ${styles.pill_success}`,
  unpublished: `${styles.pill} ${styles.pill_danger}`,
  archived: styles.pill,
};

/** Saf bileşen: veri çekmez; liste, filtre ve sayfalama (AC-1.1.3-01…05). */
export function MyProductsList({ items, total, status, page, canCreate, deleted }: Props) {
  // Silme sonrası yönlendirme (?deleted=1, delete-actions.ts): AC-1.1.4-03 başarı bildirimi.
  const notice = deleted ? <Notice tone="success" role="status" title="Taslak silindi." /> : null;

  // "Henüz bir ürününüz yok" yalnızca filtresiz ilk sayfada; aksi halde boş sonuç ayrı mesajdır.
  if (items.length === 0 && !status && page === 1) {
    return (
      <div className={layout.stack}>
        {notice}
        <div className={styles.empty}>
          <span className={styles.empty_mark} aria-hidden>
            <PackagePlus size={30} strokeWidth={1.75} />
          </span>
          <p className={styles.empty_title}>Henüz bir ürününüz yok</p>
          <p className={styles.empty_text}>
            Ekibinizin ürününü ekleyin; incelemeden geçince vitrinde görünür.
          </p>
          <NewProductLink canCreate={canCreate} />
        </div>
      </div>
    );
  }

  const pageCount = getPageCount(total);

  return (
    <div className={styles.root}>
      {notice}
      <div className={styles.toolbar}>
        <nav aria-label="Durum filtresi" className={styles.filter}>
          <ul className={styles.filter_list}>
            <li>
              <Link
                className={styles.filter_link}
                href={href({ status: null, page: 1 })}
                aria-current={!status ? "true" : undefined}
              >
                Tümü
              </Link>
            </li>
            {(Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]).map((code) => (
              <li key={code}>
                <Link
                  className={styles.filter_link}
                  href={href({ status: code, page: 1 })}
                  aria-current={status === code ? "true" : undefined}
                >
                  {PRODUCT_STATUS_LABELS[code]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <NewProductLink canCreate={canCreate} />
      </div>

      {items.length === 0 ? (
        <p className={styles.no_match}>Bu filtreyle ürün bulunamadı.</p>
      ) : (
        <ul className={styles.list}>
          {items.map((p, index) => (
            <li
              key={p.id}
              className={styles.row}
              style={{ "--i": Math.min(index, 10) } as CSSProperties}
            >
              <Link href={`/products/${p.id}`} className={styles.row_link}>
                <AppIcon name={p.name || "Adsız Taslak"} coverUrl={p.cover_url} />
                <span className={styles.body}>
                  <h3 id={nameId(p.id)} className={styles.name}>
                    {p.name || "Adsız Taslak"}
                  </h3>
                  {p.category ? <span className={styles.category}>{p.category}</span> : null}
                  <span className={styles.meta}>
                    <span className={STATUS_TONE[p.status]}>{PRODUCT_STATUS_LABELS[p.status]}</span>
                    {p.isRejected ? (
                      <span className={`${styles.pill} ${styles.pill_danger}`}>Geri Çevrildi</span>
                    ) : null}
                    {p.hasPendingRevision ? (
                      <span className={`${styles.pill} ${styles.pill_accent}`}>
                        Güncelleme incelemede
                      </span>
                    ) : null}
                    <span className={styles.date}>Son güncelleme {formatDate(p.updated_at)}</span>
                  </span>
                </span>
                {p.status === "published" ? null : (
                  <ChevronRight className={styles.chevron} size={20} aria-hidden />
                )}
              </Link>
              {/* Yayındaki ürünün güncelleme ekranına doğrudan geçiş (T-006). Satır da aynı adrese
                  gider; iç içe bağlantı olamayacağı için ayrı bağlantı, ürün adıyla açıklanır. */}
              {p.status === "published" ? (
                <Link
                  href={`/products/${p.id}`}
                  aria-describedby={nameId(p.id)}
                  className={`${buttonClass({ variant: "get" })} ${styles.update}`}
                >
                  Güncelle
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 ? (
        <nav aria-label="Sayfalama" className={styles.pager}>
          {page > 1 ? (
            <Link
              href={href({ status, page: page - 1 })}
              className={buttonClass({ variant: "secondary" })}
            >
              Önceki
            </Link>
          ) : null}{" "}
          <span className={styles.page_count}>
            Sayfa {page} / {pageCount}
          </span>{" "}
          {page < pageCount ? (
            <Link
              href={href({ status, page: page + 1 })}
              className={buttonClass({ variant: "secondary" })}
            >
              Sonraki
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
