"use client";

import { useState } from "react";
import { Button, buttonClass } from "@/shared/ui/Button";
import { profileCardPath, profileShortLinkPath } from "../paths";
import styles from "./ProfileShareCardActions.module.css";

/**
 * Profil paylaşım kartı ve kısa bağlantı araçları (T-116 · AC-7.2.4-01..03).
 * Yalnız profil sahibine gösterilir (`PublicProfile` içinde `is_owner` kontrolüyle).
 */
export function ProfileShareCardActions({
  user_id,
  short_code,
}: {
  user_id: string;
  short_code?: string | null;
}) {
  const [status, setStatus] = useState<string | null>(null);

  async function handleCopyShortLink() {
    if (!short_code) return;
    const url = `${window.location.origin}${profileShortLinkPath(short_code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Kısa bağlantı kopyalandı.");
    } catch {
      setStatus("Bağlantı kopyalanamadı. Tarayıcı iznini kontrol et.");
    }
  }

  return (
    <div className={styles.bar} aria-label="Profil paylaşım araçları">
      <a
        href={profileCardPath(user_id, "square")}
        download="profil-karti-1080x1080.png"
        className={buttonClass({ variant: "secondary", compact: true })}
      >
        Kart indir (1080×1080)
      </a>
      <a
        href={profileCardPath(user_id, "landscape")}
        download="profil-karti-1200x630.png"
        className={buttonClass({ variant: "secondary", compact: true })}
      >
        Kart indir (1200×630)
      </a>
      {short_code ? (
        <Button variant="text" compact onClick={handleCopyShortLink}>
          Kısa bağlantıyı kopyala
        </Button>
      ) : null}
      {status ? (
        <p role="status" className={styles.status}>
          {status}
        </p>
      ) : null}
    </div>
  );
}
