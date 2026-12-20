"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import styles from "./CopyLinkButton.module.css";

type Status = "idle" | "copied" | "failed";

const MESSAGES: Record<Exclude<Status, "idle">, string> = {
  copied: "Bağlantı kopyalandı.",
  failed: "Bağlantı kopyalanamadı. Adres çubuğundan kopyalayabilirsiniz.",
};

/** Düğme yazısı "Bağlantı kopyalandı" olarak bu kadar kalır, sonra eski haline döner. */
const RESET_MS = 2000;

/**
 * Ürün adresini panoya kopyalar (AC-3.1.1-01). Adres, sorgu parametreleri olmadan sayfanın
 * kendisidir. Başarıda sonuç düğmenin üzerinde görünür; ekran okuyucuya `aria-live` ile bildirilir.
 */
export function CopyLinkButton() {
  const [status, setStatus] = useState<Status>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function show(next: Exclude<Status, "idle">) {
    setStatus(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), RESET_MS);
  }

  async function copy() {
    const { origin, pathname } = window.location;
    try {
      await navigator.clipboard.writeText(`${origin}${pathname}`);
      show("copied");
    } catch {
      show("failed");
    }
  }

  return (
    <p className={layout.row}>
      <Button variant="secondary" onClick={copy}>
        {status === "copied" ? "Bağlantı kopyalandı" : "Bağlantıyı Kopyala"}
      </Button>
      <span
        role="status"
        className={
          status === "failed"
            ? styles.error
            : `${styles.status} ${status === "copied" ? "visually_hidden" : ""}`
        }
      >
        {status === "idle" ? "" : MESSAGES[status]}
      </span>
    </p>
  );
}
