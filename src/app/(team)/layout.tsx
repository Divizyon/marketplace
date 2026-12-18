import type { ReactNode } from "react";
import styles from "./team.module.css";

/** Atölye ekranları (ürünlerim, ürün formu, ekip, profil ayarları) için ortak sarmalayıcı. */
export default function TeamLayout({ children }: { children: ReactNode }) {
  return <div className={styles.area}>{children}</div>;
}
