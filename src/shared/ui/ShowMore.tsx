"use client";

import { Children, useState, type ReactNode } from "react";
import { Button } from "./Button";
import styles from "./ShowMore.module.css";

/** Düğmenin etiketi: kalan sayıyı gösterir. */
export function showMoreLabel(hidden: number): string {
  return `Diğer (${hidden})`;
}

type Props = {
  children: ReactNode;
  /** İlk görünen öğe sayısı. */
  limit?: number;
  /** Düğmenin içinde durduğu kap: `ul` için "li", `tbody` için "tr", yoksa "div". */
  as?: "div" | "li" | "tr";
  /** `as="tr"` iken düğme hücresinin kapladığı sütun sayısı. */
  colSpan?: number;
  /** Ekran okuyucu için ne gizlendiği ("ürün", "satır"). */
  noun?: string;
};

/**
 * İlk `limit` öğeyi gösterir, kalanını "Diğer (N)" ile aynı sayfada açar (adrese yansımaz).
 * Çocuklar sunucuda çizilir; bu bileşen yalnız görünürlüğü tutar. Açılınca düğme kalkar.
 */
export function ShowMore({ children, limit = 5, as = "div", colSpan = 1, noun = "öğe" }: Props) {
  const [open, setOpen] = useState(false);
  const items = Children.toArray(children);
  const hidden = items.length - limit;
  const button =
    hidden > 0 && !open ? (
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        aria-label={`${hidden} ${noun} daha göster`}
      >
        {showMoreLabel(hidden)}
      </Button>
    ) : null;
  const shown = open ? items : items.slice(0, limit);
  if (!button) return <>{shown}</>;
  if (as === "li")
    return (
      <>
        {shown}
        <li className={styles.more}>{button}</li>
      </>
    );
  if (as === "tr")
    return (
      <>
        {shown}
        <tr>
          <td colSpan={colSpan} className={styles.more}>
            {button}
          </td>
        </tr>
      </>
    );
  return (
    <>
      {shown}
      <div className={styles.more}>{button}</div>
    </>
  );
}
