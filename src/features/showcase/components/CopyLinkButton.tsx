"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import styles from "./CopyLinkButton.module.css";

type Status = "idle" | "copied" | "failed";

const MESSAGES: Record<Exclude<Status, "idle">, string> = {
  copied: "Bağlantı kopyalandı.",
  failed: "Bağlantı kopyalanamadı. Adres çubuğundan kopyalayabilirsiniz.",
};

/**
 * Ürün adresini panoya kopyalar (AC-3.1.1-01). Adres, sorgu parametreleri olmadan sayfanın
 * kendisidir. Sonuç ekran okuyucuya `aria-live` ile bildirilir.
 */
export function CopyLinkButton() {
  const [status, setStatus] = useState<Status>("idle");

  async function copy() {
    const { origin, pathname } = window.location;
    try {
      await navigator.clipboard.writeText(`${origin}${pathname}`);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <p className={layout.row}>
      <Button variant="secondary" onClick={copy}>
        Bağlantıyı Kopyala
      </Button>
      <span role="status" className={status === "failed" ? styles.error : styles.status}>
        {status === "idle" ? "" : MESSAGES[status]}
      </span>
    </p>
  );
}
