import Link from "next/link";
import { formatDate } from "@/shared/format";
import { MATURITY_LABELS } from "@/shared/product-status";
import badge from "@/shared/ui/badge.module.css";
import layout from "@/shared/ui/layout.module.css";
import type { TimelineGroup, TimelineNode } from "../timeline";
import styles from "./ContributionTimeline.module.css";

export const NO_PERIOD_LABEL = "Dönem belirtilmemiş";
export const EMPTY_TIMELINE_TEXT = "Yolculukta gösterilecek ürün henüz yok.";
export const ESTIMATED_TEXT = "tahmini";

/** Yatay şeridin taşabileceği dönem sayısı: üstündeyse kaydırma ipucu gösterilir (geniş ekran). */
const SCROLL_HINT_MIN_GROUPS = 4;

/**
 * Katkı zaman çizelgesi (T-112 · AC-7.1.2-01..04). Ürünler dönemlere göre gruplanır; her düğümde
 * ürün, güncel rol, ilk yayın tarihi, olgunluk ilerlemesi (tahmini başlangıç işaretli) ve rol
 * değişimi. Geniş ekranda dönemler soldan sağa yatay şerit, dar ekranda (≤680px) dikey çizelge.
 * Dizayn kararı gerekti: zaman çizelgesi (DESIGN.md'de kalıbı yok; token ve rozetlerle kuruldu).
 */
export function ContributionTimeline({ groups }: { groups: readonly TimelineGroup[] }) {
  if (groups.length === 0) return <p className={layout.muted}>{EMPTY_TIMELINE_TEXT}</p>;

  return (
    <div className={layout.stack_tight}>
      {groups.length >= SCROLL_HINT_MIN_GROUPS ? (
        <p className={styles.scroll_hint}>Diğer dönemleri görmek için yana kaydır.</p>
      ) : null}
      {/* Taşan şerit klavyeyle kaydırılabilsin diye odaklanabilir bölgedir. */}
      <div className={styles.track} role="region" aria-label="Dönemler" tabIndex={0}>
        <ol className={styles.periods}>
          {groups.map((group) => (
            <li key={group.key} className={styles.period}>
              <PeriodHeading group={group} />
              <ol className={styles.nodes}>
                {group.nodes.map((node) => (
                  <li key={node.product_id} className={styles.node}>
                    <Node node={node} />
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function PeriodHeading({ group }: { group: TimelineGroup }) {
  const { period } = group;
  return (
    <div className={styles.period_heading}>
      <span className={styles.period_marker} aria-hidden="true" />
      <div className={styles.period_text}>
        <h3 className={styles.period_name}>{period ? period.name : NO_PERIOD_LABEL}</h3>
        {period ? (
          <p className={styles.period_dates}>
            {formatDate(period.starts_on)}
            {period.ends_on ? ` – ${formatDate(period.ends_on)}` : ""}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Node({ node }: { node: TimelineNode }) {
  return (
    <article className={styles.card}>
      <h4 className={styles.product_name}>
        <Link href={`/showcase/${node.slug}`}>{node.name}</Link>
      </h4>

      {node.role_label || node.archived || node.role_changes.length > 0 ? (
        <ul className={badge.badges}>
          {node.role_label ? (
            <li className={badge.badge}>
              <span className="visually_hidden">Rolü: </span>
              {node.role_label}
            </li>
          ) : null}
          {node.role_changes.map((change) => (
            <li
              key={`${change.occurred_at}-${change.to}`}
              className={`${badge.badge} ${badge.accent}`}
            >
              <span className="visually_hidden">Rol değişimi: </span>
              {change.from} → {change.to}
            </li>
          ))}
          {node.archived ? <li className={badge.badge}>Arşiv</li> : null}
        </ul>
      ) : null}

      {node.first_published_at ? (
        <p className={styles.meta}>
          İlk yayın:{" "}
          <time dateTime={node.first_published_at}>{formatDate(node.first_published_at)}</time>
        </p>
      ) : null}

      {node.maturity_steps.length > 0 ? (
        <ol className={styles.steps} aria-label="Olgunluk ilerlemesi">
          {node.maturity_steps.map((step) => (
            <li
              key={`${step.occurred_at}-${step.maturity}`}
              className={step.is_estimated ? `${styles.step} ${styles.estimated}` : styles.step}
            >
              <span className={styles.step_dot} aria-hidden="true" />
              <span className={styles.step_label}>{MATURITY_LABELS[step.maturity]}</span>
              <time className={styles.step_date} dateTime={step.occurred_at}>
                {formatDate(step.occurred_at)}
              </time>
              {step.is_estimated ? (
                <span className={styles.estimated_text}>({ESTIMATED_TEXT})</span>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
    </article>
  );
}
