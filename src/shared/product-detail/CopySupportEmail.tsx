"use client";

import { useState } from "react";

type Status = "idle" | "copied" | "failed";

const MESSAGES: Record<Exclude<Status, "idle">, string> = {
  copied: "E-posta adresi kopyalandı.",
  failed: "E-posta adresi kopyalanamadı. Adresi seçip kopyalayabilirsiniz.",
};

/**
 * Destek e-postası (AC-3.2.1-03): adrese tıklanınca e-posta uygulaması açılır (`mailto:`), yanındaki
 * buton adresi tek tıkla panoya kopyalar. Sonuç ekran okuyucuya `role="status"` ile bildirilir.
 * Adresin biçimi çağıranda kontrol edilir; bileşen yalnızca verilen adresi çizer.
 */
export function CopySupportEmail({ email }: { email: string }) {
  const [status, setStatus] = useState<Status>("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <p style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
      <a href={`mailto:${email}`}>{email}</a>
      <button type="button" onClick={copy} aria-label={`${email} adresini kopyala`}>
        Kopyala
      </button>
      <span role="status" className={status === "failed" ? "alert" : "muted"}>
        {status === "idle" ? "" : MESSAGES[status]}
      </span>
    </p>
  );
}
