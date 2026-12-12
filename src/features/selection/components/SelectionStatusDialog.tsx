"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import styles from "@/shared/ui/dialog.module.css";

type Props = {
  open: boolean;
  title: string;
  confirmLabel: string;
  children: ReactNode;
  /** İşlem sürerken ana buton pasiftir: mükerrer tıklama ikinci istek göndermez. */
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Yayımlama ve kapatma onayı (T-068 · AC-4.1.5-01, -04). Yerel `<dialog>` (DESIGN.md · Pencere):
 * pencerede tek ana buton asıl eylemdir, "Vazgeç" en sonda metin butonu. Esc de vazgeçer.
 */
export function SelectionStatusDialog({
  open,
  title,
  confirmLabel,
  children,
  pending,
  onConfirm,
  onCancel,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      {open ? (
        <div className={styles.body}>
          <h2 id={titleId}>{title}</h2>
          {children}
          <div className={form.actions}>
            <Button onClick={onConfirm} disabled={pending}>
              {confirmLabel}
            </Button>
            <Button variant="text" onClick={onCancel}>
              Vazgeç
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
