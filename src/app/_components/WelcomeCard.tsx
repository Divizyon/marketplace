import Link from "next/link";
import { Suspense } from "react";
import { firstNameOf } from "@/features/auth/account";
import { getAccount } from "@/features/auth/queries";
import { read_product_icons } from "@/features/product-submission/queries";
import { summarize_work } from "@/features/product-submission/work-summary";
import { summarize_queue } from "@/features/review/queue-summary";
import { canCreateProduct } from "@/lib/auth/permissions";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { buttonClass } from "@/shared/ui/Button";
import { SignedInOnly } from "./session";
import { viewer_work } from "./work";
import styles from "./WelcomeCard.module.css";

/** Divizyon robotu: herkeste ve iki temada aynı, hareketsiz; süstür. */
function Robot() {
  return (
    <svg viewBox="0 0 100 100" className={styles.robot} aria-hidden="true">
      <rect width="100" height="100" rx="23" fill="#e1a041" />
      <g fill="#17151c">
        <rect x="48" y="17" width="4" height="14" />
        <rect x="43" y="13" width="14" height="6" rx="3" />
        <rect x="15" y="42" width="5" height="17" rx="2.5" />
        <rect x="80" y="42" width="5" height="17" rx="2.5" />
        <rect x="23" y="29" width="54" height="42" rx="12" />
        <path d="M28 100V90a12 12 0 0 1 12-12h20a12 12 0 0 1 12 12v10z" />
      </g>
      <g fill="#fff">
        <rect x="36" y="45" width="8" height="10" rx="2.5" />
        <rect x="56" y="45" width="8" height="10" rx="2.5" />
      </g>
    </svg>
  );
}

type Action = { label: string; href: string; urgent: boolean };

function ActionLink({ action, className }: { action: Action; className: string }) {
  return (
    <Link
      href={action.href}
      className={buttonClass({ variant: action.urgent ? "primary" : "secondary", className })}
    >
      {action.label}
    </Link>
  );
}

/** Özet: iş okunamazsa `null`, kart yalnız "Merhaba Ad" ile çizilir. */
async function summary_of(work: NonNullable<Awaited<ReturnType<typeof viewer_work>>>) {
  if (work.kind === "program") {
    return work.queue.ok ? summarize_queue(work.queue.data, new Date()) : null;
  }
  if (!work.products.ok) return null;
  const products = work.products.data;
  // Oluşturma yetkisi yalnız "İlk ürününü ekle" için gerekir.
  return summarize_work(products, products.length === 0 && (await canCreateProduct()));
}

export async function WelcomeContent() {
  const work = await viewer_work();
  if (!work) return null;
  const [{ name }, summary] = await Promise.all([getAccount(work.user.id), summary_of(work)]);
  const first_name = firstNameOf(name);
  const rows = summary?.rows ?? [];
  const icons = await read_product_icons(rows.map(({ id }) => id));

  return (
    <section className={styles.card} aria-labelledby="welcome-title">
      <div className={styles.head}>
        <Robot />
        <div className={styles.text}>
          <h2 id="welcome-title" className={styles.title}>
            {first_name ? `Merhaba ${first_name}` : "Merhaba"}
          </h2>
          {summary?.sentence ? (
            <p className={styles.sentence}>
              {summary.sentence}
              {summary.detail ? <span className={styles.detail}> {summary.detail}</span> : null}
            </p>
          ) : null}
        </div>
        {summary?.desktop ? (
          <ActionLink action={summary.desktop} className={styles.desktop_action} />
        ) : null}
        {summary?.mobile ? (
          <ActionLink action={summary.mobile} className={styles.mobile_action} />
        ) : null}
      </div>
      {rows.length > 0 ? (
        <ul className={styles.rows}>
          {rows.map((row) => (
            <li key={row.id} className={styles.row}>
              <AppIcon name={row.name} coverUrl={icons.get(row.id) ?? null} size="sm" />
              <span className={styles.row_text}>
                <span className={styles.row_name}>{row.name}</span>
                <span className={styles.row_status} data-urgent={row.urgent || undefined}>
                  {row.status}
                </span>
              </span>
              <Link
                href={row.href}
                aria-label={`${row.action}: ${row.name}`}
                className={buttonClass({
                  variant: row.urgent ? "primary" : "get",
                  className: styles.row_action,
                })}
              >
                {row.action}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Ürün satırlı kartla aynı yükseklikte iskelet. */
function WelcomeSkeleton() {
  return (
    <div className={`${styles.card} ${styles.skeleton}`} aria-hidden="true">
      <div className={styles.head}>
        <span className={styles.robot} />
      </div>
      <div className={styles.rows}>
        {[0, 1, 2].map((index) => (
          <span key={index} className={styles.row} />
        ))}
      </div>
    </div>
  );
}

/**
 * Vitrinin başındaki karşılama kartı (T-198; DESIGN.md · Karşılama kartı). Ziyaretçide hiçbir şey
 * çizilmez, iskelet de; oturum belli olunca iskelet, veri gelince kart görünür.
 */
export function WelcomeCard() {
  return (
    <Suspense fallback={null}>
      <SignedInOnly>
        <Suspense fallback={<WelcomeSkeleton />}>
          <WelcomeContent />
        </Suspense>
      </SignedInOnly>
    </Suspense>
  );
}
