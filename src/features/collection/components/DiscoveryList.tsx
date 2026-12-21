import Link from "next/link";
import type { CSSProperties } from "react";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { DISCOVERY_PATH, discovery_page_href } from "../discovery-paths";
import type { CountedCollection } from "../discovery-queries";
import { placeCards, spanOf } from "../masonry";
import { CollectionCard } from "./CollectionCard";
import styles from "./DiscoveryList.module.css";

type Props = { items: readonly CountedCollection[]; page: number; has_next: boolean };

/** Yayındaki bütün koleksiyonlar (AC-8.2.2-02). Sayfa numarası adrestedir, betiksiz de çalışır. */
export function DiscoveryList({ items, page, has_next }: Props) {
  if (items.length === 0) {
    const beyond = page > 1;
    return (
      <div className={layout.stack}>
        <p className={layout.muted}>
          {beyond ? "Bu sayfada koleksiyon yok." : "Henüz yayında koleksiyon yok."}
        </p>
        <div>
          <Link href={beyond ? DISCOVERY_PATH : "/"} className={buttonClass({ variant: "text" })}>
            {beyond ? "İlk sayfaya dön" : "Ürünleri keşfet"}
          </Link>
        </div>
      </div>
    );
  }
  // Masaüstünde 3, mobilde 2 sütun; konumlar sunucuda hesaplanır, ölçüm ve kayma yok.
  const wide = placeCards(items.length, 3);
  const narrow = placeCards(items.length, 2);
  return (
    <div className={layout.stack}>
      <div className={styles.wall}>
        <ul className={styles.grid}>
          {items.map((collection, index) => (
            <li
              key={collection.id}
              style={
                {
                  "--i": Math.min(index, 8),
                  "--span": spanOf(index),
                  "--c3": wide[index].column,
                  "--r3": wide[index].row,
                  "--c2": narrow[index].column,
                  "--r2": narrow[index].row,
                } as CSSProperties
              }
            >
              <CollectionCard collection={collection} heading="h2" />
            </li>
          ))}
        </ul>
      </div>
      {page > 1 || has_next ? (
        <nav aria-label="Sayfalama" className={styles.pages}>
          {page > 1 ? (
            <Link
              href={discovery_page_href(page - 1)}
              rel="prev"
              className={buttonClass({ variant: "secondary" })}
            >
              Önceki
            </Link>
          ) : null}
          <span aria-current="page" className={`${layout.small} ${layout.muted}`}>
            Sayfa {page}
          </span>
          {has_next ? (
            <Link
              href={discovery_page_href(page + 1)}
              rel="next"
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
