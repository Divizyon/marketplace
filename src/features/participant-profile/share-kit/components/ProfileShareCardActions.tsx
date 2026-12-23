"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/Button";
import actions from "../../components/profile_actions.module.css";
import { participantProfilePath } from "../../paths";
import { profileShortLinkPath } from "../paths";
import styles from "./ProfileShareCardActions.module.css";

/**
 * "Paylaş" düğmesi: profil bağlantısını kopyalar (T-116 · AC-7.2.4-03, T-194). Profil sahibine kısa
 * bağlantı (`short_code` yalnız ona okunur), ziyaretçiye profilin kendi adresi kopyalanır.
 */
export function ProfileShareCardActions({
  user_id,
  short_code,
}: {
  user_id: string;
  short_code?: string | null;
}) {
  const [status, setStatus] = useState<string | null>(null);

  async function handleCopy() {
    const path = short_code ? profileShortLinkPath(short_code) : participantProfilePath(user_id);
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setStatus(short_code ? "Kısa bağlantı kopyalandı." : "Profil bağlantısı kopyalandı.");
    } catch {
      setStatus("Bağlantı kopyalanamadı. Tarayıcı iznini kontrol et.");
    }
  }

  return (
    <>
      <Button variant="secondary" className={actions.outline} onClick={handleCopy}>
        <Share2 size={18} aria-hidden />
        Paylaş
      </Button>
      {status ? (
        <p role="status" className={styles.status}>
          {status}
        </p>
      ) : null}
    </>
  );
}
