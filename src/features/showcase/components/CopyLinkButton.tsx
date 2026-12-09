"use client";

import { useState } from "react";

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
    <p style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
      <button type="button" onClick={copy}>
        Bağlantıyı Kopyala
      </button>
      <span role="status" className={status === "failed" ? "alert" : "muted"}>
        {status === "idle" ? "" : MESSAGES[status]}
      </span>
    </p>
  );
}
