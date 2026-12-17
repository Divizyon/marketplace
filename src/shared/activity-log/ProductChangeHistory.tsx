"use client";

import { useId, useState } from "react";
import type { Result } from "@/shared/result";
import { buttonClass } from "@/shared/ui/Button";
import ui from "@/shared/ui/layout.module.css";
import panel from "@/shared/ui/panel.module.css";
import styles from "./ProductChangeHistory.module.css";
import type {
  ProductHistoryActorRef,
  ProductHistoryEntry,
  ProductHistoryPage,
  ProductHistorySummary,
} from "./types";

const dateTimeFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

function formatHistoryDateTime(isoUtc: string): string {
  return dateTimeFormatter.format(new Date(isoUtc));
}

function actorLabel(actor: { actor_name: string | null; actor_id: string | null }): string {
  return actor.actor_name ?? actor.actor_id ?? "—";
}

export type LoadMoreHistoryAction = (before_id: number) => Promise<Result<ProductHistoryPage>>;

type ProductChangeHistoryProps =
  | {
      history: ProductHistorySummary;
      initial_page?: never;
      load_more?: never;
    }
  | {
      history?: never;
      initial_page: ProductHistoryPage;
      load_more?: LoadMoreHistoryAction;
    };

/**
 * Salt okunur, en yeni üstte sıralı ürün işlem geçmişi (CU-z8r3fed2vj).
 * Hem Program Ekibi hem ürün ekibi sayfalarında ortak kullanılır; aktör maskelemesi RPC'den
 * gelen `actor_name` / `actor_is_masked` ile olduğu gibi gösterilir.
 */
export function ProductChangeHistory(props: ProductChangeHistoryProps) {
  const headingId = useId();
  const initialEntries = props.history ? props.history.entries : props.initial_page.entries;
  const initialHasMore = props.history ? false : props.initial_page.has_more;
  const initialNextBeforeId = props.history ? null : props.initial_page.next_before_id;

  const [entries, setEntries] = useState<ProductHistoryEntry[]>(initialEntries);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [nextBeforeId, setNextBeforeId] = useState<number | null>(initialNextBeforeId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const createdBy: ProductHistoryActorRef | null = props.history
    ? props.history.created_by
    : (props.initial_page.created_by ?? null);
  const lastEditedBy: ProductHistoryActorRef | null = props.history
    ? props.history.last_edited_by
    : (props.initial_page.last_edited_by ?? null);
  const showSummaryMeta = Boolean(props.history || createdBy || lastEditedBy);

  async function handleLoadMore() {
    if (!props.load_more || nextBeforeId === null || loading) return;
    setLoading(true);
    setError(null);
    try {
      const result = await props.load_more(nextBeforeId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const existingIds = new Set(entries.map((item) => item.id));
      const added = result.data.entries.filter((item) => !existingIds.has(item.id));
      setEntries((prev) => [...prev, ...added]);
      setHasMore(result.data.has_more);
      setNextBeforeId(result.data.next_before_id);
      setAnnouncement(
        added.length > 0
          ? `${added.length} yeni işlem kaydı yüklendi.`
          : "Daha eski işlem kaydı bulunmuyor.",
      );
    } catch {
      setError("Daha fazla kayıt şu an yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <div className={ui.stack}>
        <h2 id={headingId}>İşlem geçmişi</h2>
        <p className={`${ui.small} ${ui.muted}`}>
          Geçmiş kayıtları değiştirilemez ve silinemez.
        </p>

        {showSummaryMeta ? (
          <div className={ui.row}>
            <p className={ui.small}>
              <strong>Ekleyen:</strong>{" "}
              {createdBy ? (
                <>
                  {actorLabel(createdBy)} ·{" "}
                  <time dateTime={createdBy.at}>{formatHistoryDateTime(createdBy.at)}</time>
                </>
              ) : (
                "—"
              )}
            </p>
            <p className={ui.small}>
              <strong>Son düzenleyen:</strong>{" "}
              {lastEditedBy ? (
                <>
                  {actorLabel(lastEditedBy)} ·{" "}
                  <time dateTime={lastEditedBy.at}>{formatHistoryDateTime(lastEditedBy.at)}</time>
                </>
              ) : (
                "—"
              )}
            </p>
          </div>
        ) : null}

        {entries.length === 0 ? (
          <p className={ui.muted}>Henüz işlem kaydı yok.</p>
        ) : (
          <ol className={styles.list}>
            {entries.map((entry) => (
              <li key={entry.id} className={styles.item}>
                <p className={styles.meta}>
                  <strong>{entry.action_label}</strong> —{" "}
                  <span data-masked={entry.actor_is_masked ? "true" : undefined}>
                    {actorLabel(entry)}
                  </span>{" "}
                  ·{" "}
                  <time className={ui.muted} dateTime={entry.created_at}>
                    {formatHistoryDateTime(entry.created_at)}
                  </time>
                </p>

                {entry.notes && entry.notes.length > 0
                  ? entry.notes.map((note, idx) => (
                      <p key={`${entry.id}:note:${idx}`} className={styles.note}>
                        {note}
                      </p>
                    ))
                  : null}

                {entry.reason ? (
                  <p className={styles.reason}>
                    <strong>Gerekçe:</strong> {entry.reason}
                  </p>
                ) : null}

                {entry.changes.length > 0 ? (
                  <ul className={styles.changes}>
                    {entry.changes.map((change) => (
                      <li key={`${entry.id}:${change.field}`} className={ui.small}>
                        <strong>{change.field_label}:</strong> {change.from} → {change.to}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
        )}

        <div className={styles.sr_only} aria-live="polite" aria-atomic="true">
          {announcement}
        </div>

        {props.load_more && hasMore && nextBeforeId !== null ? (
          <div className={styles.footer}>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <button
              type="button"
              className={buttonClass({ variant: "secondary" })}
              onClick={handleLoadMore}
              disabled={loading}
              aria-busy={loading}
            >
              {loading ? "Yükleniyor…" : "Daha fazla"}
            </button>
          </div>
        ) : error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
