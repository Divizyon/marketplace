"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import { closeSelection, publishSelection } from "../actions";
import {
  SELECTION_CLOSED,
  SELECTION_NO_PRODUCTS,
  SELECTION_PUBLISHED,
  SELECTION_STALE_HELP,
  type SelectionStatus,
  type SelectionStatusActionResult,
} from "../types";
import { unpublishedProductsText } from "../warnings";
import styles from "./SelectionStatusActions.module.css";
import { SelectionStatusDialog } from "./SelectionStatusDialog";

type Props = {
  selectionId: string;
  title: string;
  status: SelectionStatus;
  /** Seçkinin ekrandaki son sürümü; koşullu geçiş için gönderilir (AC-4.1.3-05 kalıbı). */
  version: string;
  onVersionChange: (updatedAt: string) => void;
  productCount: number;
  /** Seçkideki ama vitrinden kalkmış ürünler: yayımlamada uyarı, engel değil (AC-4.1.5-01). */
  unpublishedCount: number;
};

type Pending = "publish" | "close" | null;

/**
 * Seçkinin durum eylemleri (T-068 · AC-4.1.5-01, -04). "Yayınla" Taslak ve Kapalı seçkide,
 * "Kapat" Yayında seçkide görünür; ikisi de onay ister. Durum istemcide yazılmaz: geçiş sunucuda
 * koşullu yapılır, sayfa sunucudan yeniden çizilir (ADR v8 §4.2). Arşivdeki seçkide eylem yoktur.
 */
export function SelectionStatusActions({
  selectionId,
  title,
  status,
  version,
  onVersionChange,
  productCount,
  unpublishedCount,
}: Props) {
  const [dialog, setDialog] = useState<Pending>(null);
  const [saving, startSaving] = useTransition();
  const [result, setResult] = useState<{ done: Pending; outcome: SelectionStatusActionResult }>();
  const reasonId = useId();

  const canPublish = status === "draft" || status === "closed";
  if (!canPublish && status !== "published") return null;
  const noProducts = productCount === 0;

  function run(kind: "publish" | "close") {
    startSaving(async () => {
      const call = kind === "publish" ? publishSelection : closeSelection;
      const outcome = await call(selectionId, version);
      if (outcome.ok) onVersionChange(outcome.updated_at);
      setResult({ done: kind, outcome });
      setDialog(null);
    });
  }

  const outcome = result?.outcome;

  return (
    <section className={styles.actions} aria-label="Seçki durumu">
      <div className={styles.buttons}>
        {canPublish ? (
          <Button
            variant="secondary"
            disabled={noProducts || saving}
            aria-describedby={noProducts ? reasonId : undefined}
            onClick={() => setDialog("publish")}
          >
            Yayınla
          </Button>
        ) : (
          <Button variant="secondary" disabled={saving} onClick={() => setDialog("close")}>
            Kapat
          </Button>
        )}
        {canPublish && noProducts ? (
          <p id={reasonId} className={form.help}>
            {SELECTION_NO_PRODUCTS}
          </p>
        ) : null}
      </div>

      {outcome && !outcome.ok ? (
        <Notice tone="error" title={outcome.error}>
          {outcome.stale ? (
            <div className={styles.stale}>
              <p>{SELECTION_STALE_HELP}</p>
              <Button variant="secondary" onClick={() => window.location.reload()}>
                Güncel hali yükle
              </Button>
            </div>
          ) : null}
        </Notice>
      ) : null}
      {outcome?.ok ? (
        <Notice
          tone="success"
          role="status"
          title={result?.done === "publish" ? SELECTION_PUBLISHED : SELECTION_CLOSED}
        />
      ) : null}

      <SelectionStatusDialogs
        open={dialog}
        title={title}
        unpublishedCount={unpublishedCount}
        pending={saving}
        onConfirm={run}
        onCancel={() => setDialog(null)}
      />
    </section>
  );
}

function SelectionStatusDialogs({
  open,
  title,
  unpublishedCount,
  pending,
  onConfirm,
  onCancel,
}: {
  open: Pending;
  title: string;
  unpublishedCount: number;
  pending: boolean;
  onConfirm: (kind: "publish" | "close") => void;
  onCancel: () => void;
}) {
  return (
    <>
      <SelectionStatusDialog
        open={open === "publish"}
        title="Seçkiyi yayınla"
        confirmLabel="Yayınla"
        pending={pending}
        onConfirm={() => onConfirm("publish")}
        onCancel={onCancel}
      >
        <p>“{title}” Yayında olacak. Kısa bağlantı ve QR kodu çalışmaya başlar.</p>
        {unpublishedCount > 0 ? (
          <Notice tone="info" role="status" title={unpublishedProductsText(unpublishedCount)}>
            Ziyaretçiler bu ürünleri seçkide görmez. Yine de yayımlayabilirsin.
          </Notice>
        ) : null}
      </SelectionStatusDialog>
      <SelectionStatusDialog
        open={open === "close"}
        title="Seçkiyi kapat"
        confirmLabel="Kapat"
        pending={pending}
        onConfirm={() => onConfirm("close")}
        onCancel={onCancel}
      >
        <p>
          “{title}” kapatılacak. Kısa bağlantı ve QR kodları hemen çalışmayı bırakır; süren bir
          sunum varsa o da biter. Kapalı seçkiyi daha sonra yeniden yayımlayabilirsin.
        </p>
      </SelectionStatusDialog>
    </>
  );
}
