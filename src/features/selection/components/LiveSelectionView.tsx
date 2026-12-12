import { formatDate } from "@/shared/format";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
import type { ViewerProduct, ViewerView } from "../queries";
import styles from "./LiveSelection.module.css";

type Props = {
  selection: { title: string; event_date: string };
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
      className={buttonClass({ variant: primary ? "primary" : "secondary" })}
    >
      Ürün sayfasına git
    </a>
  );
}

/** İzleyici sayfası (US-4.3.2): başlık, tarih, "Şu an sahnede" ve sunum sırasıyla liste. */
export function LiveSelectionView({ selection, view, reconnecting }: Props) {
  const current = view.current_product;
  return (
    <div className={layout.stack_loose}>
      <header className={layout.stack_tight}>
        <h1>{selection.title}</h1>
        <p className={layout.muted}>{formatDate(selection.event_date)}</p>
      </header>

      {reconnecting ? (
        <Notice tone="info" role="status" title="Bağlantı yeniden kuruluyor" />
      ) : null}

      <section aria-labelledby="on-stage" className={`${layout.box} ${styles.on_stage}`}>
        <h2 id="on-stage">Şu an sahnede</h2>
        {current ? (
          <div className={styles.current}>
            {current.cover_url ? (
              // İmzalı kısa ömürlü URL: next/image kullanılmaz. Ad başlıkta okunur.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.cover_url} alt="" className={styles.cover} />
            ) : (
              <div aria-hidden="true" className={styles.cover} />
            )}
            <div className={layout.stack_tight}>
              <p className={styles.name}>{current.name}</p>
              {current.team_name ? <p className={layout.muted}>{current.team_name}</p> : null}
              <ProductLink product={current} primary />
            </div>
          </div>
        ) : (
          <p className={layout.muted}>Şu anda sahnede sunum yok</p>
        )}
      </section>

      <section aria-labelledby="products" className={layout.stack}>
        <h2 id="products">Ürünler</h2>
        {view.phase === "not_started" ? (
          <p className={layout.muted}>Ürünler sunum başlayınca burada listelenecek.</p>
        ) : (
          <ol className={`${layout.plain_list} ${layout.stack}`}>
            {view.products.map((product) => (
              <li key={product.product_id} className={styles.item}>
                <div>
                  <p className={styles.name}>{product.name}</p>
                  {product.team_name ? <p className={layout.muted}>{product.team_name}</p> : null}
                </div>
                <ProductLink product={product} />
              </li>
            ))}
          </ol>
        )}
        {view.phase === "live" && view.remaining_count > 0 ? (
          <p className={layout.muted}>{view.remaining_count} ürün daha sunulacak</p>
        ) : null}
      </section>
    </div>
  );
}
