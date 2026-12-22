"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/Button";
import { profileShortLinkPath } from "../paths";
import styles from "./ProfileShareCardActions.module.css";

/**
 * Profil kısa bağlantısını kopyalama aracı (T-116 · AC-7.2.4-03).
 * Yalnız profil sahibine gösterilir (`PublicProfile` içinde `is_owner` kontrolüyle);
 * kısa kod yoksa hiçbir şey çizilmez.
 */
export function ProfileShareCardActions({ short_code }: { short_code?: string | null }) {
  const [status, setStatus] = useState<string | null>(null);

  if (!short_code) return null;
  const short_path = profileShortLinkPath(short_code);

  async function handleCopyShortLink() {
    const url = `${window.location.origin}${short_path}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Kısa bağlantı kopyalandı.");
    } catch {
      setStatus("Bağlantı kopyalanamadı. Tarayıcı iznini kontrol et.");
    }
  }

  return (
    <div className={styles.bar} aria-label="Profil paylaşım araçları">
      <Button variant="text" compact onClick={handleCopyShortLink}>
        Kısa bağlantıyı kopyala
      </Button>
      {status ? (
        <p role="status" className={styles.status}>
          {status}
        </p>
      ) : null}
    </div>
  );
}
