import type { CSSProperties } from "react";
import { formatDate } from "@/shared/format";
import { buttonClass } from "@/shared/ui/Button";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import { Notice } from "@/shared/ui/Notice";
import type { ViewerProduct, ViewerView } from "../queries";
import styles from "./LiveSelection.module.css";

type Props = {
  view: ViewerView;
  reconnecting: boolean;
};

/**
 * "Ürün sayfasına git" düz `<a>`dır: Next prefetch'i sayım route'unu açıp sayacı şişirirdi. Botlar
 * izlemesin diye `nofollow`.
 * Geri dönüşte kaydırma konumunu tarayıcı korur (AC-4.3.2-04).
 */
function ProductLink({ product, primary }: { product: ViewerProduct; primary?: boolean }) {
  return (
    <a
      href={product.href}
      rel="nofollow"
      className={buttonClass({ variant: primary ? "primary" : "secondary", compact: !primary })}
    >
      Ürün sayfasına git
    </a>
  );
}

/**
 * İzleyici sayfası (US-4.3.2): başlık, tarih, "Şu an sahnede" ve sunum sırasıyla liste. Sahnedeki
 * ürün değişince kart ürün kimliğiyle yeniden çizilir ve kısa bir girişle yenilendiğini gösterir.
 */
export function LiveSelectionView({ view, reconnecting }: Props) {
  const current = view.current_product;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{view.title}</h1>
        <p className={styles.date}>
          {view.phase === "live" ? <span className={styles.live} aria-hidden /> : null}
          {formatDate(view.event_date)}
        </p>
      </header>

      {reconnecting ? (
        <Notice tone="info" role="status" title="Bağlantı yeniden kuruluyor" />
      ) : null}

      <section aria-labelledby="on-stage" className={styles.on_stage}>
        <h2 id="on-stage" className={styles.stage_title}>
          Şu an sahnede
        </h2>
        {current ? (
          <div key={current.product_id} className={styles.current}>
            {current.cover_url ? (
              // İmzalı kısa ömürlü URL: next/image kullanılmaz. Ad başlıkta okunur.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.cover_url} alt="" className={styles.cover} />
            ) : (
              <div
                aria-hidden="true"
                data-tone={toneOf(current.name)}
                className={`${styles.cover} ${styles.placeholder} ${tone.tone}`}
              >
                {initialOf(current.name)}
              </div>
            )}
            <div className={styles.current_text}>
              <p className={styles.current_name}>{current.name}</p>
              {current.team_name ? <p className={styles.team}>{current.team_name}</p> : null}
              <ProductLink product={current} primary />
            </div>
          </div>
        ) : (
          <p className={styles.empty}>Şu anda sahnede sunum yok</p>
        )}
      </section>

      <section aria-labelledby="products" className={styles.products}>
        <h2 id="products">Ürünler</h2>
        {view.phase === "not_started" ? (
          <p className={styles.empty}>Ürünler sunum başlayınca burada listelenecek.</p>
        ) : (
          <ol className={styles.list}>
            {view.products.map((product, index) => (
              <li
                key={product.product_id}
                className={styles.item}
                style={{ "--i": Math.min(index, 8) } as CSSProperties}
              >
                <AppIcon
                  name={product.name}
                  coverUrl={product.icon_url ?? product.cover_url}
                  size="sm"
                />
                <div className={styles.item_text}>
                  <p className={styles.name}>{product.name}</p>
                  {product.team_name ? <p className={styles.team}>{product.team_name}</p> : null}
                </div>
                <ProductLink product={product} />
              </li>
            ))}
          </ol>
        )}
        {view.phase === "live" && view.remaining_count > 0 ? (
          <p className={styles.remaining}>{view.remaining_count} ürün daha sunulacak</p>
        ) : null}
      </section>
    </div>
  );
}
