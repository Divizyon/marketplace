import Link from "next/link";
import { formatDate } from "@/shared/format";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import badge from "@/shared/ui/badge.module.css";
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
    <div>
      <Link href="/products/new" className={buttonClass({ variant: "primary" })}>
        Yeni Ürün Oluştur
      </Link>
    </div>
  );
}

const nameId = (id: string) => `product-${id}-name`;

/** Saf bileşen: veri çekmez; liste, filtre ve sayfalama (AC-1.1.3-01…05). */
export function MyProductsList({ items, total, status, page, canCreate, deleted }: Props) {
  // Silme sonrası yönlendirme (?deleted=1, delete-actions.ts): AC-1.1.4-03 başarı bildirimi.
  const notice = deleted ? <Notice tone="success" role="status" title="Taslak silindi." /> : null;

  // "Henüz bir ürününüz yok" yalnızca filtresiz ilk sayfada; aksi halde boş sonuç ayrı mesajdır.
  if (items.length === 0 && !status && page === 1) {
    return (
      <div className={layout.stack}>
        {notice}
        <p className={layout.muted}>Henüz bir ürününüz yok</p>
        <NewProductLink canCreate={canCreate} />
      </div>
    );
  }

  const pageCount = getPageCount(total);

  return (
    <div className={layout.stack_loose}>
      {notice}
      <NewProductLink canCreate={canCreate} />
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

      {items.length === 0 ? (
        <p className={layout.muted}>Bu filtreyle ürün bulunamadı.</p>
      ) : (
        <ul className={styles.grid}>
          {items.map((p) => (
            <li key={p.id} className={styles.card}>
              <Link href={`/products/${p.id}`} className={styles.card_link}>
                {/* Sabit 140px görsel alanı: kapaklı ve kapaksız kart aynı yeri tutar, düzen kaymaz. */}
                {p.cover_url ? (
                  // İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
                  // Ürün adı başlıkta okunduğu için görsel süs olarak işaretlenir.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.cover_url} alt="" loading="lazy" className={styles.thumb} />
                ) : (
                  <div
                    aria-hidden="true"
                    data-testid="cover-placeholder"
                    data-initial={(p.name || "Adsız Taslak").trim().charAt(0)}
                    className={`${styles.thumb} ${styles.placeholder}`}
                  />
                )}
                <div className={styles.body}>
                  <h3 id={nameId(p.id)} className={styles.name}>
                    {p.name || "Adsız Taslak"}
                  </h3>
                  <p className={styles.meta}>
                    {p.category}
                    {p.category ? " · " : ""}
                    <span className={badge.badge}>{PRODUCT_STATUS_LABELS[p.status]}</span>
                    {p.isRejected ? (
                      <>
                        {" "}
                        <span className={badge.badge}>Geri Çevrildi</span>
                      </>
                    ) : null}
                    {p.hasPendingRevision ? (
                      <>
                        {" "}
                        <span className={badge.badge}>Güncelleme incelemede</span>
                      </>
                    ) : null}
                    {" · "}
                    Son güncelleme: {formatDate(p.updated_at)}
                  </p>
                </div>
              </Link>
              {/* Yayındaki ürünün güncelleme ekranına doğrudan geçiş (T-006). Kart da aynı adrese
                  gider; iç içe bağlantı olamayacağı için ayrı bağlantı, ürün adıyla açıklanır. */}
              {p.status === "published" ? (
                <div className={styles.footer}>
                  <Link
                    href={`/products/${p.id}`}
                    aria-describedby={nameId(p.id)}
                    className={buttonClass({ variant: "text" })}
                  >
                    Güncelle
                  </Link>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 ? (
        <nav aria-label="Sayfalama" className={layout.row}>
          {page > 1 ? (
            <Link
              href={href({ status, page: page - 1 })}
              className={buttonClass({ variant: "secondary" })}
            >
              Önceki
            </Link>
          ) : null}{" "}
          <span className={`${layout.muted} ${layout.small}`}>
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
