import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import styles from "./PersonalShelves.module.css";

/** Vitrinden /stats sayfasına giden raf. Veri okumaz; sayılar /stats sayfasında. */
export function StatsShelf() {
  return (
    <section aria-labelledby="stats-shelf" className={styles.shelf}>
      <h2 id="stats-shelf" className={styles.title}>
        Rakamlarla
      </h2>
      <Link href="/stats" className={buttonClass({ variant: "secondary" })}>
        İstatistikleri gör
      </Link>
    </section>
  );
}
