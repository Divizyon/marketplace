"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "@/shared/ui/Button";
import styles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";

type Props = {
  open: boolean;
  title: string;
  confirm_label: string;
  children: ReactNode;
  /** İşlem sürerken düğmeler pasiftir: mükerrer tıklama ikinci istek göndermez. */
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Koleksiyon işlemlerinin onay penceresi (T-128). Yerel `<dialog>` (DESIGN.md · Pencere): tek ana
 * düğme asıl eylemdir, "Vazgeç" en sonda metin düğmesi. Esc de vazgeçer, tarih alanında Enter onaylar.
 */
export function CollectionStatusDialog({
  open,
  title,
  confirm_label,
  children,
  pending,
  onConfirm,
  onCancel,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title_id = useId();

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
      aria-labelledby={title_id}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
    >
      {open ? (
        <form
          className={styles.body}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!pending) onConfirm();
          }}
        >
          <h2 id={title_id}>{title}</h2>
          {children}
          <div className={form.actions}>
            <Button type="submit" disabled={pending}>
              {confirm_label}
            </Button>
            <Button variant="text" disabled={pending} onClick={onCancel}>
              Vazgeç
            </Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
