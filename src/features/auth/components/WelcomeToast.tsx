"use client";

import { useEffect, useState } from "react";
import { WELCOME_COOKIE } from "../account";
import styles from "./WelcomeToast.module.css";

/** Görünme süresi; `WelcomeToast.module.css`teki çıkış gecikmesiyle birlikte değişir. */
export const WELCOME_TOAST_MS = 3500;

/**
 * Girişten sonraki ilk sayfada bir kez görünen bildirim (T-198). Karşılama çerezini siler; sonraki
 * yüklemede sunucu onu çizmez. Yalnız kök layout'ta, tek kez kullanılır (`WelcomeNotice`).
 */
export function WelcomeToast({ first_name }: { first_name: string | null }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; path=/`;
    const timer = window.setTimeout(() => setVisible(false), WELCOME_TOAST_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <p role="status" className={styles.toast}>
      {first_name ? `Giriş yaptın. Hoş geldin, ${first_name}.` : "Giriş yaptın. Hoş geldin."}
    </p>
  );
}
