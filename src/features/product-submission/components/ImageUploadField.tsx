"use client";

import { Button } from "@/shared/ui/Button";
import { WarningIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import styles from "./ImageUploadField.module.css";

/** Kuyruktaki bir yüklemenin durumu. */
export type UploadItemState =
  | { status: "queued" }
  | { status: "uploading"; progress: number }
  | { status: "failed"; error: string };

/**
 * Tek dosyanın yükleme satırı (AC-1.2.1-04): ilerleme çubuğu, hata mesajı ve "Tekrar yükle".
 * Saf bileşen: kuyruğu `ProductImages` yönetir.
 */
export function ImageUploadField({
  fileName,
  label,
  state,
  onRetry,
  onRemove,
}: {
  fileName: string;
  /** "Kapak" ya da "Galeri". */
  label: string;
  state: UploadItemState;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const percent = state.status === "uploading" ? Math.round(state.progress * 100) : 0;
  return (
    <li className={styles.item}>
      <span className={styles.name}>
        {label}: {fileName}
      </span>
      {state.status === "failed" ? (
        <>
          <p role="alert" className={form.error}>
            <WarningIcon size={16} />
            <span>{state.error}</span>
          </p>
          <div className={form.actions}>
            <Button variant="secondary" onClick={onRetry}>
              Tekrar yükle
            </Button>
            <Button variant="text" onClick={onRemove}>
              Vazgeç
            </Button>
          </div>
        </>
      ) : (
        <>
          <progress
            max={100}
            value={state.status === "uploading" ? percent : undefined}
            aria-label={`${fileName} yükleniyor`}
            className={styles.progress}
          />
          <span className={form.help} aria-live="polite">
            {state.status === "queued" ? "Sırada bekliyor…" : `Yükleniyor… %${percent}`}
          </span>
        </>
      )}
    </li>
  );
}
