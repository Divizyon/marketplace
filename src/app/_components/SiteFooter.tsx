import { Logo } from "@/shared/ui/Logo";
import { ThemeSwitcher } from "@/shared/ui/ThemeSwitcher";
import styles from "./SiteFooter.module.css";

/**
 * Alt bilgi (DESIGN.md · Sayfa şablonları · Alt bilgi): solda logo. Tema seçici burada da durur;
 * giriş yapmamış ziyaretçi temayı buradan değiştirir (PO kararı, T-096).
 */
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <Logo className={styles.logo} />
        <p className={styles.text}>021 x Divizyon ürün vitrini</p>
        <ThemeSwitcher className={styles.theme} />
      </div>
    </footer>
  );
}
