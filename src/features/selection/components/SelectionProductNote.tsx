"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import { validateNote } from "../schemas";
import { SELECTION_LIMITS } from "../types";
import { SelectionCountedField } from "./SelectionCountedField";
import styles from "./SelectionProductNote.module.css";

type Props = {
  productName: string;
  note: string | null;
  /** Doğrulanmış not; `null` notu siler. */
  onSave: (note: string | null) => void;
  onCancel: () => void;
};

/**
 * Seçkideki ürünün notu (T-065 · AC-4.1.2-05): düz metin, en fazla 500 karakter, anlık sayaçlı.
 * Sınırı aşan yazım ve yapıştırma kesilir; kayıttan önce aynı kural yine doğrulanır.
 * Not yalnızca sunucu görünümünde gösterilir, ziyaretçiye dönmez.
 */
export function SelectionProductNote({ productName, note, onSave, onCancel }: Props) {
  const [value, setValue] = useState(note ?? "");
  const [error, setError] = useState<string>();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateNote(value);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSave(result.note);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={styles.note}
      aria-label={`${productName} notu`}
    >
      <SelectionCountedField
        label="Not"
        name="note"
        value={value}
        onValueChange={(next) => {
          setValue(next);
          setError(undefined);
        }}
        max={SELECTION_LIMITS.note_max}
        multiline
        rows={3}
        error={error}
      />
      <p className={form.help}>
        Not yalnızca sunucu görünümünde görünür; ziyaretçiye gösterilmez. Boş bırakırsan not
        silinir.
      </p>
      <div className={styles.actions}>
        <Button type="submit" variant="secondary">
          Notu kaydet
        </Button>
        <Button variant="text" onClick={onCancel}>
          Vazgeç
        </Button>
      </div>
    </form>
  );
}
