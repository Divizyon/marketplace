"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import segmented from "@/shared/ui/segmented.module.css";
import { get_collection_qr_png, get_collection_share_card } from "../share-actions";
import { EMBED_THEME_LABELS, EMBED_THEMES, embed_code, type EmbedTheme } from "../embed-code";
import type { CollectionShareData } from "../share";
import {
  COLLECTION_CARD_UNAVAILABLE,
  COLLECTION_QR_UNAVAILABLE,
  type CollectionPngResult,
} from "../types";
import styles from "./CollectionSharePanel.module.css";

type Props = { slug: string; title: string; share: CollectionShareData };
type Message = { tone: "success" | "error"; text: string };

export const LINK_COPIED = "Bağlantı kopyalandı.";
export const LINK_COPY_FAILED = "Bağlantı kopyalanamadı. Bağlantıyı seçip kendin kopyala.";
export const CODE_COPIED = "Gömme kodu kopyalandı.";
export const CODE_COPY_FAILED = "Gömme kodu kopyalanamadı. Kodu seçip kendin kopyala.";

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

function base64_to_blob(base64: string, type: string): Blob {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new Blob([bytes], { type });
}

async function copy_text(text: string, done: string, failed: string): Promise<Message> {
  try {
    await navigator.clipboard.writeText(text);
    return { tone: "success", text: done };
  } catch {
    return { tone: "error", text: failed };
  }
}

/**
 * Koleksiyonu paylaşma ve gömme (T-131 · US-8.2.3). Görünüm seçkinin paylaşım paneliyle aynıdır
 * (SelectionSharePanel); "Paylaş" butonuyla açılır, ürünleri aşağı itmez. "Göm" yalnızca Program Ekibi izin verdiyse görünür.
 */
export function CollectionSharePanel({ slug, title, share }: Props) {
  const [open, setOpen] = useState(false);
  const panel_id = useId();
  const [message, setMessage] = useState<Message | null>(null);
  const [downloading, startDownload] = useTransition();
  const filename = `koleksiyon-${slug}`;

  function download_png(
    load: (slug: string) => Promise<CollectionPngResult>,
    name: string,
    failed: string,
  ) {
    setMessage(null);
    startDownload(async () => {
      try {
        const result = await load(slug);
        if (result.ok) {
          download(base64_to_blob(result.png_base64, "image/png"), name);
        } else {
          setMessage({ tone: "error", text: result.error });
        }
      } catch {
        setMessage({ tone: "error", text: failed });
      }
    });
  }

  function download_svg() {
    setMessage(null);
    download(new Blob([share.qr_svg], { type: "image/svg+xml" }), `${filename}-qr.svg`);
  }

  return (
    <div className={styles.panel}>
      <div>
        <Button
          variant="secondary"
          aria-expanded={open}
          aria-controls={panel_id}
          onClick={() => setOpen((current) => !current)}
        >
          Paylaş
        </Button>
      </div>
      <div id={panel_id} role="group" aria-label="Paylaş" hidden={!open} className={styles.panel}>
        <div className={styles.content}>
          <div
            role="img"
            aria-label="Koleksiyonun QR kodu"
            className={styles.qr}
            // QR SVG'si sunucuda shared/qr ile üretilir; kullanıcı girdisi içermez.
            dangerouslySetInnerHTML={{ __html: share.qr_svg }}
          />
          <div className={styles.details}>
            <p className={styles.label}>Koleksiyon bağlantısı</p>
            <p className={styles.link}>{share.page_url}</p>
            <div className={styles.buttons}>
              <Button
                variant="secondary"
                onClick={async () =>
                  setMessage(await copy_text(share.page_url, LINK_COPIED, LINK_COPY_FAILED))
                }
              >
                Bağlantıyı kopyala
              </Button>
              <Button variant="secondary" onClick={download_svg}>
                QR indir (SVG)
              </Button>
              <Button
                variant="secondary"
                disabled={downloading}
                onClick={() =>
                  download_png(
                    get_collection_qr_png,
                    `${filename}-qr.png`,
                    COLLECTION_QR_UNAVAILABLE,
                  )
                }
              >
                QR indir (PNG)
              </Button>
              <Button
                variant="secondary"
                disabled={downloading}
                onClick={() =>
                  download_png(
                    get_collection_share_card,
                    `${filename}-kart.png`,
                    COLLECTION_CARD_UNAVAILABLE,
                  )
                }
              >
                Paylaşım kartını indir
              </Button>
            </div>
            <CopyNotice message={message} />
          </div>
        </div>
        {share.embed_url ? <EmbedCode embed_url={share.embed_url} title={title} /> : null}
      </div>
    </div>
  );
}

function EmbedCode({ embed_url, title }: { embed_url: string; title: string }) {
  const [theme, setTheme] = useState<EmbedTheme>("light");
  const [message, setMessage] = useState<Message | null>(null);
  const code = embed_code(embed_url, title, theme);

  return (
    <div className={styles.embed}>
      <h2 className={styles.title}>Göm</h2>
      <div role="group" aria-label="Gömme teması" className={segmented.segmented}>
        {EMBED_THEMES.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={theme === value}
            className={segmented.option}
            onClick={() => {
              setTheme(value);
              setMessage(null);
            }}
          >
            {EMBED_THEME_LABELS[value]}
          </button>
        ))}
      </div>
      <div className={form.field}>
        <label htmlFor="collection-embed-code">Gömme kodu</label>
        <textarea
          id="collection-embed-code"
          readOnly
          rows={4}
          value={code}
          onFocus={(event) => event.currentTarget.select()}
          aria-describedby="collection-embed-code-help"
        />
        <p id="collection-embed-code-help" className={form.help}>
          Kodu sitene yapıştır. Koleksiyonun ilk 6 ürünü görünür ve kendiliğinden güncellenir.
        </p>
      </div>
      <div className={styles.buttons}>
        <Button
          variant="secondary"
          onClick={async () => setMessage(await copy_text(code, CODE_COPIED, CODE_COPY_FAILED))}
        >
          Gömme kodunu kopyala
        </Button>
      </div>
      <CopyNotice message={message} />
    </div>
  );
}

function CopyNotice({ message }: { message: Message | null }) {
  if (!message) return null;
  return (
    <Notice
      tone={message.tone}
      role={message.tone === "success" ? "status" : "alert"}
      title={message.text}
    />
  );
}
