"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import ui from "@/shared/ui/layout.module.css";
import { COLLECTION_LIMITS, CURATOR_NOTE_LABEL, type CollectionProduct } from "../types";
import { useUnsavedChangesGuard } from "../useUnsavedChangesGuard";
import { CollectionCountedField } from "./CollectionCountedField";
import { CollectionCuratorNote } from "./CollectionCuratorNote";
import styles from "./CollectionNoteEditor.module.css";

type Props = {
  product: CollectionProduct;
  /** Listede başka işlem sürerken kayıt başlatılmaz. */
  busy?: boolean;
  /** Hata metni döner, başarıda `null`. `product.curator_note` beklenen kayıtlı nottur. */
  onSave: (product: CollectionProduct, note: string) => Promise<string | null>;
};

/**
 * Ürün satırındaki küratör notu (AC-8.1.3-02): kayıtlı not ve yerinde düzenleme. Hatada yazılan metin
 * durur. Kayıtlı not düzenleme sırasında değişirse güncel hâli gösterilir; ikinci kayıt onun yerine geçer.
 */
export function CollectionNoteEditor({ product, busy = false, onSave }: Props) {
  const saved = product.curator_note ?? "";
  /** Düzenleme açıkken yazılan metin ve açıldığı andaki kayıtlı not. */
  const [draft, setDraft] = useState<{ text: string; base: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startSave] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const was_open = useRef(false);
  const open = draft !== null;

  useUnsavedChangesGuard(draft !== null && draft.text !== draft.base);

  // Açılınca alana, kapanınca düzenleme butonuna odaklanır.
  useEffect(() => {
    if (open === was_open.current) return;
    was_open.current = open;
    root.current?.querySelector<HTMLElement>(open ? "textarea" : "button")?.focus();
  }, [open]);

  function close() {
    setDraft(null);
    setError(null);
  }

  function save(text: string) {
    if (pending || busy) return;
    setError(null);
    startSave(async () => {
      const failure = await onSave(product, text);
      if (failure === null) close();
      else setError(failure);
    });
  }

  if (draft === null) {
    return (
      <div ref={root} className={styles.note}>
        {saved ? <CollectionCuratorNote note={saved} /> : null}
        <Button
          variant="text"
          aria-label={`${product.name} için ${saved ? "küratör notunu düzenle" : "küratör notu ekle"}`}
          onClick={() => setDraft({ text: saved, base: saved })}
        >
          {saved ? "Notu düzenle" : "Not ekle"}
        </Button>
      </div>
    );
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label={`${product.name} küratör notu`}
      className={`${ui.stack} ${styles.editor}`}
    >
      {error ? <ErrorMessage message={error} /> : null}
      {saved !== draft.base ? (
        <Notice
          tone="info"
          role="status"
          title={saved ? `Kayıtlı not: “${saved}”` : "Kayıtlı not silinmiş."}
        >
          Kaydedersen seninki geçerli olur.
        </Notice>
      ) : null}
      <CollectionCountedField
        label={CURATOR_NOTE_LABEL}
        name={`curator-note-${product.id}`}
        value={draft.text}
        onValueChange={(text) => setDraft({ ...draft, text })}
        max={COLLECTION_LIMITS.curator_note_max}
        multiline
        rows={3}
      />
      <p className={form.help}>
        Yalnız bu koleksiyonda görünür. Boş kaydedersen ya da ürün koleksiyondan çıkarsa not
        silinir.
      </p>
      <div className={form.actions}>
        <Button
          variant="secondary"
          aria-label={`${product.name} küratör notunu kaydet`}
          disabled={pending || busy || draft.text === saved}
          onClick={() => save(draft.text)}
        >
          {pending ? "Kaydediliyor…" : "Notu kaydet"}
        </Button>
        <Button variant="text" disabled={pending} onClick={close}>
          Vazgeç
        </Button>
      </div>
    </div>
  );
}
