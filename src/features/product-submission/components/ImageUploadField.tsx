"use client";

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
    <li className="stack" style={{ gap: "0.25rem" }}>
      <span>
        {label}: {fileName}
      </span>
      {state.status === "failed" ? (
        <>
          <p role="alert" className="field-error">
            {state.error}
          </p>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" onClick={onRetry}>
              Tekrar yükle
            </button>
            <button type="button" onClick={onRemove}>
              Vazgeç
            </button>
          </div>
        </>
      ) : (
        <>
          <progress
            max={100}
            value={state.status === "uploading" ? percent : undefined}
            aria-label={`${fileName} yükleniyor`}
          />
          <span className="muted" aria-live="polite">
            {state.status === "queued" ? "Sırada bekliyor…" : `Yükleniyor… %${percent}`}
          </span>
        </>
      )}
    </li>
  );
}
