"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import styles from "@/shared/ui/dialog.module.css";

type Props = {
  /** Çıkarılacak ürünün adı; `null` iken pencere kapalıdır. */
  productName: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Ürünü seçkiden çıkarma onayı (T-066 · AC-4.1.3-02). Yerel `<dialog>` (DESIGN.md · Pencere):
 * pencerede tek ana buton asıl eylemdir, "Vazgeç" en sonda metin butonu. Esc de vazgeçer.
 */
export function RemoveSelectionProductDialog({ productName, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const open = productName !== null;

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
          <h2 id={titleId}>Ürünü seçkiden çıkar</h2>
          <p>“{productName}” seçkiden çıkarılacak. Ürüne yazdığın not da silinecek.</p>
          <div className={form.actions}>
            <Button onClick={onConfirm}>Çıkar</Button>
            <Button variant="text" onClick={onCancel}>
              Vazgeç
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
