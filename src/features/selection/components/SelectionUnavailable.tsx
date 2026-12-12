import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import styles from "./LiveSelection.module.css";

const MESSAGES = {
  unavailable: "Bu seçki şu anda erişime kapalı",
  not_found: "Seçki bulunamadı",
} as const;

/** Taslak, Kapalı ya da Arşivlendi seçki ve olmayan seçki ekranı (AC-4.3.2-05). */
export function SelectionUnavailable({ kind }: { kind: keyof typeof MESSAGES }) {
  return (
    <section className={styles.status}>
      <h1>{MESSAGES[kind]}</h1>
      <Link href="/" className={buttonClass()}>
        Vitrine git
      </Link>
    </section>
  );
}
