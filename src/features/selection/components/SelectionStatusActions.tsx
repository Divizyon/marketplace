"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import { archiveSelection, closeSelection, publishSelection, unarchiveSelection } from "../actions";
import {
  SELECTION_ARCHIVE_KEEPS,
  SELECTION_ARCHIVE_REQUIRES_CLOSE,
  SELECTION_ARCHIVED,
  SELECTION_CLOSED,
  SELECTION_NO_PRODUCTS,
  SELECTION_PUBLISHED,
  SELECTION_STALE_HELP,
  SELECTION_UNARCHIVED,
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

type Kind = "publish" | "close" | "archive" | "unarchive";
type Pending = Kind | null;

const ACTIONS: Record<Kind, typeof publishSelection> = {
  publish: publishSelection,
  close: closeSelection,
  archive: archiveSelection,
  unarchive: unarchiveSelection,
};

const SUCCESS: Record<Kind, string> = {
  publish: SELECTION_PUBLISHED,
  close: SELECTION_CLOSED,
  archive: SELECTION_ARCHIVED,
  unarchive: SELECTION_UNARCHIVED,
};

/**
 * Seçkinin durum eylemleri (T-068 · AC-4.1.5-01, -04; T-069 · AC-4.1.6-01, -03). Hepsi onay ister.
 * - Taslak ve Kapalı: "Yayınla" ve "Arşive Kaldır".
 * - Yayında: "Kapat"; arşiv butonu yerine önce kapatılması gerektiği yazar (sunucu da reddeder).
 * - Arşiv: yalnız "Geri Getir"; seçki önceki durumuna döner.
 * Durum istemcide yazılmaz: geçiş sunucuda koşullu yapılır, sayfa sunucudan yeniden çizilir (ADR v8 §4.2).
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
  const [result, setResult] = useState<{ done: Kind; outcome: SelectionStatusActionResult }>();
  const reasonId = useId();

  const archived = status === "archived";
  const canPublish = status === "draft" || status === "closed";
  const noProducts = productCount === 0;

  function run(kind: Kind) {
    startSaving(async () => {
      const outcome = await ACTIONS[kind](selectionId, version);
      if (outcome.ok) onVersionChange(outcome.updated_at);
      setResult({ done: kind, outcome });
      setDialog(null);
    });
  }

  const outcome = result?.outcome;

  return (
    <section className={styles.actions} aria-label="Seçki durumu">
      <div className={styles.buttons}>
        {archived ? (
          <Button variant="secondary" disabled={saving} onClick={() => setDialog("unarchive")}>
            Geri Getir
          </Button>
        ) : canPublish ? (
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
        {canPublish ? (
          <Button variant="secondary" disabled={saving} onClick={() => setDialog("archive")}>
            Arşive Kaldır
          </Button>
        ) : null}
        {canPublish && noProducts ? (
          <p id={reasonId} className={form.help}>
            {SELECTION_NO_PRODUCTS}
          </p>
        ) : null}
        {status === "published" ? (
          <p className={form.help}>{SELECTION_ARCHIVE_REQUIRES_CLOSE}</p>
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
      {result && outcome?.ok ? (
        <Notice tone="success" role="status" title={SUCCESS[result.done]} />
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
  onConfirm: (kind: Kind) => void;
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
      <SelectionStatusDialog
        open={open === "archive"}
        title="Seçkiyi arşive kaldır"
        confirmLabel="Arşive Kaldır"
        pending={pending}
        onConfirm={() => onConfirm("archive")}
        onCancel={onCancel}
      >
        <p>
          “{title}” arşive kaldırılacak. Varsayılan listede görünmez, bağlantıları açılmaz ve
          düzenlenemez.
        </p>
        <Notice tone="info" role="status" title={SELECTION_ARCHIVE_KEEPS} />
      </SelectionStatusDialog>
      <SelectionStatusDialog
        open={open === "unarchive"}
        title="Seçkiyi geri getir"
        confirmLabel="Geri Getir"
        pending={pending}
        onConfirm={() => onConfirm("unarchive")}
        onCancel={onCancel}
      >
        <p>
          “{title}” arşivden çıkıp önceki durumuna dönecek. Ürünler, sıraları, notları ve
          istatistikleri olduğu gibi korunur.
        </p>
      </SelectionStatusDialog>
    </>
  );
}
