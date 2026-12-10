import type { CSSProperties } from "react";
import Link from "next/link";
import { formatDate } from "@/shared/format";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { getPageCount, type ListParams } from "../my-products";
import type { MyProduct } from "../types";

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
      <Link href="/products/new" className="badge">
        Yeni Ürün Oluştur
      </Link>
    </div>
  );
}

// Sabit 16:9 kutu: kapaklı ve kapaksız kart aynı yeri tutar, düzen kaymaz (shared/product-card ile aynı kalıp).
const THUMB: CSSProperties = {
  display: "block",
  width: "6rem",
  aspectRatio: "16 / 9",
  objectFit: "cover",
  borderRadius: "0.25rem",
};

const nameId = (id: string) => `product-${id}-name`;

/** Saf bileşen: veri çekmez; liste, filtre ve sayfalama (AC-1.1.3-01…05). */
export function MyProductsList({ items, total, status, page, canCreate, deleted }: Props) {
  // Silme sonrası yönlendirme (?deleted=1, delete-actions.ts): AC-1.1.4-03 başarı bildirimi.
  const notice = deleted ? <p role="status">Taslak silindi.</p> : null;

  // "Henüz bir ürününüz yok" yalnızca filtresiz ilk sayfada; aksi halde boş sonuç ayrı mesajdır.
  if (items.length === 0 && !status && page === 1) {
    return (
      <div className="stack">
        {notice}
        <p className="muted">Henüz bir ürününüz yok</p>
        <NewProductLink canCreate={canCreate} />
      </div>
    );
  }

  const pageCount = getPageCount(total);

  return (
    <div className="stack">
      {notice}
      <NewProductLink canCreate={canCreate} />
      <nav aria-label="Durum filtresi">
        <ul>
          <li>
            <Link
              href={href({ status: null, page: 1 })}
              aria-current={!status ? "true" : undefined}
            >
              Tümü
            </Link>
          </li>
          {(Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]).map((code) => (
            <li key={code}>
              <Link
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
        <p className="muted">Bu filtreyle ürün bulunamadı.</p>
      ) : (
        <ul className="stack">
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`/products/${p.id}`} className="card">
                {p.cover_url ? (
                  // İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
                  // Ürün adı başlıkta okunduğu için görsel süs olarak işaretlenir.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.cover_url} alt="" loading="lazy" style={THUMB} />
                ) : (
                  <div
                    aria-hidden="true"
                    data-testid="cover-placeholder"
                    style={{ ...THUMB, background: "var(--border)" }}
                  />
                )}
                <h3 id={nameId(p.id)}>{p.name || "Adsız Taslak"}</h3>
                <p className="muted">
                  {p.category}
                  {p.category ? " · " : ""}
                  <span className="badge">{PRODUCT_STATUS_LABELS[p.status]}</span>
                  {p.isRejected ? (
                    <>
                      {" "}
                      <span className="badge">Geri Çevrildi</span>
                    </>
                  ) : null}
                  {p.hasPendingRevision ? (
                    <>
                      {" "}
                      <span className="badge">Güncelleme incelemede</span>
                    </>
                  ) : null}
                  {" · "}
                  Son güncelleme: {formatDate(p.updated_at)}
                </p>
              </Link>
              {/* Yayındaki ürünün güncelleme ekranına doğrudan geçiş (T-006). Kart da aynı adrese
                  gider; iç içe bağlantı olamayacağı için ayrı bağlantı, ürün adıyla açıklanır. */}
              {p.status === "published" ? (
                <Link href={`/products/${p.id}`} aria-describedby={nameId(p.id)}>
                  Güncelle
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 ? (
        <nav aria-label="Sayfalama">
          {page > 1 ? <Link href={href({ status, page: page - 1 })}>Önceki</Link> : null}{" "}
          <span className="muted">
            Sayfa {page} / {pageCount}
          </span>{" "}
          {page < pageCount ? <Link href={href({ status, page: page + 1 })}>Sonraki</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
