"use client";

import Link from "next/link";
import { Button } from "@/shared/ui/Button";
import { WarningIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import { type ChecklistItem, type ChecklistState, isSubmittable } from "../submission-checklist";
import styles from "./SubmissionChecklist.module.css";

const STATE_LABELS: Record<ChecklistState, string> = {
  done: "Tamam",
  missing: "Eksik",
  invalid: "Hatalı",
  pending: "Bekleniyor",
};

const STATE_MARKS: Record<ChecklistState, string> = {
  done: "✓",
  missing: "○",
  invalid: "✕",
  pending: "…",
};

export const NOT_SUBMITTABLE_TEXT =
  "Eksik ya da hatalı maddeler tamamlanmadan ürün incelemeye gönderilemez.";

/**
 * Canlı eksik kontrol listesi (T-013 · AC-1.5.1-01…04). Saf bileşen: maddeleri prop olarak alır.
 * Alan ve bölüm maddesi tıklanınca `onSelect` çağrılır (kaydırma ve vurgu çağıranda · AC-1.5.1-03);
 * ayrı sayfadaki madde (bağlantılar, ekip) bağlantıdır. Liste açılır-kapanır bir kutudur.
 *
 * shortcut: PO masaüstünde formun yanında sabit panel istedi; CSS yaklaşımı seçilmediği ve
 * globals.css'e dokunulmadığı için (geliştirici kararı, 7 Ara) liste formun üstünde durur.
 */
export function SubmissionChecklist({
  items,
  onSelect,
}: {
  items: readonly ChecklistItem[];
  onSelect: (item: ChecklistItem) => void;
}) {
  const done = items.filter((item) => item.state === "done").length;
  const submittable = isSubmittable(items);

  return (
    <details open className={styles.checklist} aria-label="Gönderim için kontrol listesi">
      <summary className={styles.summary}>
        Gönderim için kontrol listesi · {done}/{items.length} tamam
      </summary>
      {submittable ? (
        <p role="status" className={styles.state_text}>
          Tüm maddeler tamam; ürünü incelemeye gönderebilirsiniz.
        </p>
      ) : (
        <p role="status" className={styles.state_text}>
          {NOT_SUBMITTABLE_TEXT}
        </p>
      )}
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.id} data-state={item.state} className={styles.item}>
            <span aria-hidden="true" className={styles.mark}>
              {STATE_MARKS[item.state]}
            </span>
            <div className={styles.content}>
              {item.state === "done" ? (
                <span>{item.label}</span>
              ) : item.target.kind === "page" ? (
                <Link href={item.target.href}>{item.label}</Link>
              ) : (
                <Button
                  variant="text"
                  className={styles.item_button}
                  onClick={() => onSelect(item)}
                >
                  {item.label}
                </Button>
              )}{" "}
              <span className={styles.state_label}>· {STATE_LABELS[item.state]}</span>
              {item.message ? (
                item.state === "pending" ? (
                  <p className={form.help}>{item.message}</p>
                ) : (
                  <p className={form.error}>
                    <WarningIcon size={16} />
                    <span>{item.message}</span>
                  </p>
                )
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}
