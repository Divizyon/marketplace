import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import { SELECTION_PAGE_PATH } from "../paths";
import styles from "./LiveSelection.module.css";

type ReturnSelection = { id: string; title: string };

/**
 * Etkinlikten (kısa bağlantı ya da QR) gelen ziyaretçiye ürün sayfasının üstünde gösterilir
 * (AC-4.3.1-03). Yalnızca ekler; ürün sayfasının içeriğini değiştirmez.
 */
export function SelectionReturnLink({ selection }: { selection: ReturnSelection }) {
  return (
    <p>
      <Link
        href={SELECTION_PAGE_PATH(selection.id)}
        className={buttonClass({ variant: "secondary" })}
      >
        {selection.title} seçkisine dön
      </Link>
    </p>
  );
}

/**
 * Seçkideki ürün vitrinden kalkmışsa: vitrinin 404 metni, seçkiye dönüş bağlantısıyla (AC-4.3.1-04).
 */
export function SelectionProductNotFound({ selection }: { selection: ReturnSelection }) {
  return (
    <section className={styles.status}>
      <h1>Sayfa bulunamadı</h1>
      <Link href={SELECTION_PAGE_PATH(selection.id)} className={buttonClass()}>
        {selection.title} seçkisine dön
      </Link>
      <Link href="/" className={buttonClass({ variant: "secondary" })}>
        Vitrine dön
      </Link>
    </section>
  );
}
