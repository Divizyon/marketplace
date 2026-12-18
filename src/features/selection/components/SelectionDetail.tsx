"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { formatDate } from "@/shared/format";
import { Notice } from "@/shared/ui/Notice";
import badge from "@/shared/ui/badge.module.css";
import {
  isSelectionEditable,
  SELECTION_SHARE_LOAD_FAILED,
  SELECTION_STATUS_LABELS,
  type SelectionCandidate,
  type SelectionDetailData,
  type SelectionProductItem,
  type SelectionShareLink,
} from "../types";
import { SAME_TITLE_SAVED_WARNING, skippedProductsText } from "../warnings";
import { SelectionCopyDialog } from "./SelectionCopyDialog";
import { SelectionEditForm } from "./SelectionEditForm";
import { SelectionProductsEditor } from "./SelectionProductsEditor";
import { SelectionSharePanel } from "./SelectionSharePanel";
import { SelectionStatusActions } from "./SelectionStatusActions";
import styles from "./SelectionDetail.module.css";

type Props = {
  selection: SelectionDetailData;
  /** Seçkideki ürünler, `position` sırasıyla; ürün bilgisi yayımlanmış güncel sürümden okunur. */
  items: readonly SelectionProductItem[];
  /** Ürün ekleme listesi (T-065): sunucuda `q` ile aranan yayındaki ürünler. */
  candidates: readonly SelectionCandidate[];
  query?: string;
  /** Yayında seçkinin kısa bağlantısı ve QR'ı (T-068); diğer durumlarda ya da okunamazsa `null`. */
  share?: SelectionShareLink | null;
  /** Kopyalama penceresinin yeni seçki id'si (T-070); sayfa isteğinde bir kez üretilir. */
  copyId: string;
  /** Bu seçki kopya olarak yeni açıldıysa kaynakta alınmayan ürün sayısı (`?skipped=N`, AC-4.1.7-02). */
  skippedCount?: number;
  /** Seçki yeni oluşturuldu ve başka bir seçkiyle aynı başlığı taşıyor (`?same_title=1`, AC-4.1.1-03). */
  sameTitle?: boolean;
};

export const ARCHIVED_LOCK_MESSAGE = "Bu seçki arşivde. Arşivdeki seçki düzenlenemez.";

/**
 * Seçki detay ve düzenleme ekranı (T-066 · AC-4.1.3-01…06).
 * - Başlık, tarih, açıklama, durum, ürün sayısı ve son düzenleyen; ürünler sunum sırasıyla.
 * - Taslak, Yayında ve Kapalı seçkide başlık, açıklama ve tarih düzenlenir; ürün onayla çıkarılır.
 * - Arşivdeki seçki salt okunurdur: form ve ürün eylemleri gösterilmez (sunucu da reddeder).
 * - Yayımlama ve kapatma onayla yapılır; Yayında seçkide paylaşım paneli görünür (T-068 · AC-4.1.5).
 * - Taslak ve Kapalı seçki onayla arşive kaldırılır, arşivdeki "Geri Getir" ile önceki durumuna döner
 *   (T-069 · AC-4.1.6). Arşivde paylaşım paneli ve Yayınla/Kapat görünmez.
 *   Durum istemcide yazılmaz (ADR v8 §4.2): geçiş sunucuda, sonra sayfa sunucudan yeniden çizilir.
 * - Her durumda (Arşiv dahil) "Seçkiyi kopyala": kopya Taslak olarak açılır (T-070 · AC-4.1.7). Kopyaya
 *   yönlendirildikten sonra alınmayan ürün sayısı bildirilir.
 *
 * Seçkinin sürümü (`updated_at`) yalnızca burada tutulur: bilgi formu ve ürün işlemleri her kayıtta
 * dönen yeni sürümü buraya yazar, sonraki kayıt onu gönderir. Böylece ürün ekleyen kullanıcı ardından
 * başlığı kaydettiğinde kendi değişikliği "başka biri değiştirdi" sayılmaz (AC-4.1.3-05).
 */
export function SelectionDetail({
  selection,
  items,
  candidates,
  query,
  share = null,
  copyId,
  skippedCount = 0,
  sameTitle = false,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [searching, startSearch] = useTransition();
  const editable = isSelectionEditable(selection.status);
  const [version, setVersion] = useState(selection.updated_at);
  const unpublishedCount = items.filter((item) => item.unpublished).length;

  // Arama sayfa adresinde tutulur (AGENTS.md · Mimari ve güvenlik); sorgu sunucuda çalışır.
  function search(text: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (text) params.set("q", text);
    else params.delete("q");
    const next = params.toString();
    startSearch(() => router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false }));
  }

  return (
    <div className={styles.detail}>
      <header className={styles.header}>
        <h1 className={styles.title}>{selection.title}</h1>
        <ul className={badge.badges}>
          <li className={badge.badge} data-testid="selection-status">
            Durum: {SELECTION_STATUS_LABELS[selection.status]}
          </li>
        </ul>
      </header>

      {sameTitle ? <Notice tone="info" role="status" title={SAME_TITLE_SAVED_WARNING} /> : null}

      {skippedCount > 0 ? (
        <Notice tone="info" role="status" title={skippedProductsText(skippedCount, true)} />
      ) : null}

      <dl className={styles.summary} aria-label="Seçki özeti">
        <div className={styles.summary_row}>
          <dt>Etkinlik tarihi</dt>
          <dd>{formatDate(selection.event_date)}</dd>
        </div>
        <div className={styles.summary_row}>
          <dt>Kısa açıklama</dt>
          <dd>{selection.description ?? "Açıklama yok"}</dd>
        </div>
        <div className={styles.summary_row}>
          <dt>Ürün sayısı</dt>
          <dd>{items.length}</dd>
        </div>
        <div className={styles.summary_row}>
          <dt>Son düzenleyen</dt>
          <dd>
            {selection.updated_by_name ?? "Bilinmiyor"} · {formatDate(selection.updated_at)}
          </dd>
        </div>
      </dl>

      <SelectionStatusActions
        selectionId={selection.id}
        title={selection.title}
        status={selection.status}
        version={version}
        onVersionChange={setVersion}
        productCount={items.length}
        unpublishedCount={unpublishedCount}
      />

      <SelectionCopyDialog
        sourceId={selection.id}
        sourceTitle={selection.title}
        copyId={copyId}
        unpublishedCount={unpublishedCount}
      />

      {selection.status === "published" ? (
        share ? (
          <SelectionSharePanel selectionId={selection.id} share={share} />
        ) : (
          <Notice tone="error" title={SELECTION_SHARE_LOAD_FAILED} />
        )
      ) : null}

      {editable ? (
        <section className={styles.section} aria-labelledby="selection-edit-title">
          <h2 id="selection-edit-title" className={styles.section_title}>
            Seçki bilgileri
          </h2>
          <SelectionEditForm
            selectionId={selection.id}
            updatedAt={version}
            onVersionChange={setVersion}
            initialValues={{
              title: selection.title,
              description: selection.description ?? "",
              event_date: selection.event_date,
            }}
          />
        </section>
      ) : (
        <Notice tone="info" role="status" title={ARCHIVED_LOCK_MESSAGE} />
      )}

      <SelectionProductsEditor
        selectionId={selection.id}
        version={version}
        onVersionChange={setVersion}
        initialItems={items}
        candidates={candidates}
        onSearch={search}
        query={query}
        searching={searching}
        readOnly={!editable}
        confirmRemove
      />
    </div>
  );
}
