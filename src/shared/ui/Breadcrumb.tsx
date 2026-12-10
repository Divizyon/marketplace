import Link from "next/link";
import styles from "./Breadcrumb.module.css";

export type BreadcrumbItem = { label: string; href?: string };

/**
 * Breadcrumb (DESIGN.md · Breadcrumb): önceki adımlar bağlantı, son adım düz metin; ayırıcı "/".
 */
export function Breadcrumb({ items }: { items: readonly BreadcrumbItem[] }) {
  return (
    <nav aria-label="Konum" className={styles.nav}>
      <ol className={styles.list}>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${index}:${item.label}`} className={styles.item}>
              {item.href && !last ? (
                <Link href={item.href}>{item.label}</Link>
              ) : (
                <span aria-current={last ? "page" : undefined}>{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
