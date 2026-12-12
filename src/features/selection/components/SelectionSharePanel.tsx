"use client";

import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import { getSelectionQrPng } from "../actions";
import type { SelectionShareLink } from "../types";
import styles from "./SelectionSharePanel.module.css";

type Props = {
  selectionId: string;
  share: SelectionShareLink;
};

export const LINK_COPIED = "Bağlantı kopyalandı.";
export const LINK_COPY_FAILED = "Bağlantı kopyalanamadı. Bağlantıyı seçip kendin kopyala.";

type Message = { tone: "success" | "error"; text: string };

/** Tarayıcıda dosya indirir; geçici adres indirme başladıktan sonra bırakılır. */
function download(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

function base64ToBlob(base64: string, type: string): Blob {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new Blob([bytes], { type });
}

/**
 * Yayında seçkinin paylaşım paneli (T-068 · AC-4.1.5-02). Kısa bağlantı işaretsiz gösterilir ve
 * kopyalanır (elle yazılan bağlantı); QR `?via=qr` taşır. SVG sunucudan hazır gelir, PNG baskı için
 * sunucuda `qr_png` ile üretilir. Taslak ve Kapalı seçkide panel çizilmez (çağıran karar verir).
 */
export function SelectionSharePanel({ selectionId, share }: Props) {
  const [message, setMessage] = useState<Message | null>(null);
  const [downloading, startDownload] = useTransition();
  const filename = `secki-${share.code}-qr`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(share.url);
      setMessage({ tone: "success", text: LINK_COPIED });
    } catch {
      setMessage({ tone: "error", text: LINK_COPY_FAILED });
    }
  }

  function downloadSvg() {
    setMessage(null);
    download(new Blob([share.qr_svg], { type: "image/svg+xml" }), `${filename}.svg`);
  }

  function downloadPng() {
    setMessage(null);
    startDownload(async () => {
      const result = await getSelectionQrPng(selectionId);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      download(base64ToBlob(result.png_base64, "image/png"), `${filename}.png`);
    });
  }

  return (
    <section className={styles.panel} aria-labelledby="selection-share-title">
      <h2 id="selection-share-title" className={styles.title}>
        Paylaş
      </h2>
      <div className={styles.content}>
        <div
          role="img"
          aria-label="Seçkinin QR kodu"
          className={styles.qr}
          // QR SVG'si sunucuda shared/qr ile üretilir; kullanıcı girdisi içermez.
          dangerouslySetInnerHTML={{ __html: share.qr_svg }}
        />
        <div className={styles.details}>
          <p className={styles.label}>Kısa bağlantı</p>
          <p className={styles.link} data-testid="selection-share-link">
            {share.display}
          </p>
          <div className={styles.buttons}>
            <Button variant="secondary" onClick={copy}>
              Kopyala
            </Button>
            <Button variant="secondary" onClick={downloadSvg}>
              SVG indir
            </Button>
            <Button variant="secondary" onClick={downloadPng} disabled={downloading}>
              PNG indir
            </Button>
          </div>
          {message ? (
            <Notice
              tone={message.tone}
              role={message.tone === "success" ? "status" : "alert"}
              title={message.text}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}
