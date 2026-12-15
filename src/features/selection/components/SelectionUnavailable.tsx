import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import styles from "./LiveSelection.module.css";

const MESSAGES = {
  unavailable: "Bu seçki şu anda erişime kapalı",
  not_found: "Seçki bulunamadı",
  /** Vitrinden kalkmış ürünün kısa kodu, seçki Yayında değilken; Yayındaysa SelectionProductNotFound. */
  product: "Sayfa bulunamadı",
} as const;

export type SelectionUnavailableKind = keyof typeof MESSAGES;

/** Taslak, Kapalı ya da Arşivlendi seçki, olmayan seçki ve kalkmış ürün kodu ekranı (AC-4.3.2-05). */
export function SelectionUnavailable({ kind }: { kind: SelectionUnavailableKind }) {
  return (
    <section className={styles.status}>
      <h1>{MESSAGES[kind]}</h1>
      <Link href="/" className={buttonClass()}>
        Vitrine git
      </Link>
    </section>
  );
}
