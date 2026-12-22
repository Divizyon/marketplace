import { Plus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { formatDate } from "@/shared/format";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import tone from "@/shared/ui/tone.module.css";
import { UNITS, unitLabel } from "@/shared/units/units";
import { ProfileAvatar } from "../components/ProfileAvatar";
import actions from "../components/profile_actions.module.css";
import { ProfileTabIndicator } from "../components/ProfileTabIndicator";
import tab_styles from "../components/ProfileTabs.module.css";
import page_styles from "../components/PublicProfile.module.css";
import { PROFILE_SETTINGS_PATH, PROGRAM_PROFILE_PATH } from "../paths";
import {
  type ProgramProfile,
  type ProgramReview,
  type ProgramSelection,
  SELECTION_STATUS_LABELS,
  type SelectionStatus,
  type TeamMember,
} from "./program-profile";
import styles from "./ProgramProfileView.module.css";

export type ProgramTab = "selections" | "reviews" | "events";

/** `?tab=reviews`, `?tab=events`; diğer her değer Seçkiler'dir. */
export function parseProgramTab(value: string | string[] | undefined): ProgramTab {
  return value === "reviews" || value === "events" ? value : "selections";
}

const REVIEWS_HREF = `${PROGRAM_PROFILE_PATH}?tab=reviews`;
const TABS = [
  { tab: "selections", label: "Seçkiler", href: PROGRAM_PROFILE_PATH },
  { tab: "reviews", label: "İncelemeler", href: REVIEWS_HREF },
  { tab: "events", label: "Etkinlikler", href: `${PROGRAM_PROFILE_PATH}?tab=events` },
] as const;

const RECENT_REVIEWS = 3;
const VISIBLE_MEMBERS = 5;

/** `tone.module.css` tonu: yayında amber, taslak kahve, kapalı ve arşiv açık gri. */
const STATUS_TONES: Record<SelectionStatus, number> = {
  published: 0,
  draft: 3,
  closed: 5,
  archived: 5,
};

/**
 * Program Ekibi üyesinin kendi profili (DESIGN.md · Profil). Düzen katılımcı profiliyle aynıdır.
 * "Sorumlu olduğu birimler" herkeste üç birimi de gösterir: kişiye atanmış birim veritabanında yoktur.
 */
export function ProgramProfileView({ profile, tab }: { profile: ProgramProfile; tab: ProgramTab }) {
  const { reviews, selections } = profile;
  const stats = [
    [profile.reviewed_product_count, "incelenen ürün"],
    [selections.length, "hazırlanan seçki"],
    [profile.upcoming_count, "yaklaşan etkinlik"],
  ] as const;

  return (
    <article className={`${page_styles.page} ${styles.page}`}>
      <div className={page_styles.band}>
        <p className={page_styles.unit}>
          <span className={page_styles.unit_icon} aria-hidden>
            <ShieldCheck size={18} />
          </span>
          <span>
            <span className={page_styles.unit_label}>Rol</span>
            <span className={page_styles.unit_name}>Program Ekibi</span>
          </span>
        </p>
      </div>

      <header className={page_styles.header}>
        <span className={page_styles.avatar}>
          <ProfileAvatar user_id={profile.user_id} src={profile.photo_url} />
        </span>
        <div className={page_styles.identity}>
          <h1 className={page_styles.name}>{profile.full_name || "Program Ekibi"}</h1>
          {profile.headline ? <p className={page_styles.meta}>{profile.headline}</p> : null}
        </div>
      </header>

      <div className={page_styles.actions}>
        <Link
          href={PROFILE_SETTINGS_PATH}
          className={buttonClass({ variant: "secondary", className: actions.inverse })}
        >
          Profili düzenle
        </Link>
      </div>

      <div className={page_styles.main}>
        <ul className={page_styles.stats} aria-label="Sayılarla">
          {stats.map(([count, label]) => (
            <li key={label} className={page_styles.stat} data-zero={count === 0 || undefined}>
              <span className={page_styles.stat_count}>{count}</span> <span>{label}</span>
            </li>
          ))}
        </ul>

        <nav aria-label="Profil bölümleri">
          <ul className={tab_styles.tabs}>
            {TABS.map((item) => (
              <li key={item.tab} className={tab_styles.item}>
                <Link
                  href={item.href}
                  className={tab_styles.tab}
                  aria-current={item.tab === tab ? "page" : undefined}
                  scroll={false}
                >
                  {item.tab === tab ? (
                    <ProfileTabIndicator className={tab_styles.indicator} />
                  ) : null}
                  <span className={tab_styles.label}>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {tab === "reviews" ? (
          <section aria-labelledby="program-reviews-title" className={styles.section}>
            <h2 id="program-reviews-title">İncelemeleri</h2>
            {profile.has_more_reviews ? (
              <p className={layout.muted}>Son {reviews.length} inceleme gösteriliyor.</p>
            ) : null}
            <div className={`${page_styles.card} ${styles.wide}`}>
              <ReviewList reviews={reviews} />
            </div>
          </section>
        ) : tab === "events" ? (
          <section aria-labelledby="program-events-title" className={styles.section}>
            <h2 id="program-events-title">Etkinlikleri</h2>
            <div className={`${page_styles.card} ${styles.wide}`}>
              <EventList selections={selections} />
            </div>
          </section>
        ) : (
          <>
            <section aria-labelledby="program-selections-title" className={styles.section}>
              <div className={styles.head}>
                <h2 id="program-selections-title">Hazırladığı seçkiler</h2>
                <Link href="/review/selections/new" className={buttonClass()}>
                  <Plus size={18} aria-hidden />
                  Seçki oluştur
                </Link>
              </div>
              {selections.length > 0 ? (
                <ul className={styles.grid}>
                  {selections.map((selection) => (
                    <SelectionCard key={selection.id} selection={selection} />
                  ))}
                </ul>
              ) : (
                <p className={layout.muted}>Henüz hazırlanmış seçki yok.</p>
              )}
            </section>
            <section
              aria-labelledby="program-recent-title"
              className={`${page_styles.card} ${styles.wide}`}
            >
              <div className={styles.head}>
                <h2 id="program-recent-title">Son incelemeleri</h2>
                {reviews.length > RECENT_REVIEWS ? (
                  <Link href={REVIEWS_HREF} scroll={false} className={styles.all}>
                    Tümü
                  </Link>
                ) : null}
              </div>
              <ReviewList reviews={reviews.slice(0, RECENT_REVIEWS)} />
            </section>
          </>
        )}
      </div>

      <section
        aria-labelledby="program-queue-title"
        className={`${page_styles.card} ${page_styles.about} ${styles.side}`}
      >
        <h2 id="program-queue-title">Sorumlu olduğu birimler</h2>
        <ul>
          {profile.units.map(({ unit, published, waiting }) => {
            const Icon = UNITS.find((u) => u.code === unit)!.Icon;
            return (
              <li key={unit}>
                <span className={styles.queue_icon} aria-hidden>
                  <Icon size={20} />
                </span>
                <span>
                  <span className={styles.strong}>{unitLabel(unit)}</span>
                  <span className={styles.sub}>{published} yayında ürün</span>
                </span>
                {waiting > 0 ? <span className={styles.waiting}>{waiting} bekliyor</span> : null}
              </li>
            );
          })}
        </ul>
      </section>

      {profile.other_members.length > 0 ? (
        <section
          aria-labelledby="program-members-title"
          className={`${page_styles.card} ${page_styles.people} ${styles.side}`}
        >
          <h2 id="program-members-title">Diğer program ekibi üyeleri</h2>
          <MemberList members={profile.other_members.slice(0, VISIBLE_MEMBERS)} />
          {profile.other_members.length > VISIBLE_MEMBERS ? (
            <details>
              <summary className={styles.more}>Tümü ({profile.other_members.length})</summary>
              <MemberList members={profile.other_members.slice(VISIBLE_MEMBERS)} />
            </details>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}

/** Kişilere bağlantı yok: üyenin sayfasını şimdilik yalnız kendisi açabilir. */
function MemberList({ members }: { members: readonly TeamMember[] }) {
  return (
    <ul>
      {members.map((member) => (
        <li key={member.user_id}>
          <ProfileAvatar user_id={member.user_id} src={null} size="small" />
          <span className={styles.strong}>{member.full_name}</span>
        </li>
      ))}
    </ul>
  );
}

function SelectionCard({ selection }: { selection: ProgramSelection }) {
  return (
    <li>
      <Link
        href={`/review/selections/${selection.id}`}
        prefetch={false}
        data-tone={STATUS_TONES[selection.status]}
        className={`${tone.tone} ${styles.selection}`}
      >
        <span className={styles.status}>{SELECTION_STATUS_LABELS[selection.status]}</span>
        <span>
          <h3 className={styles.title}>{selection.title}</h3>
          <span className={styles.count}>{selection.product_count} ürün</span>
        </span>
      </Link>
      <p className={styles.event}>
        <span className={styles.sub}>Etkinlik</span>
        {formatDate(selection.event_date)}
      </p>
    </li>
  );
}

/** Ayrı etkinlik kaydı yoktur; etkinlik, seçkinin tarihidir. Eskiden yeniye sıralanır. */
function EventList({ selections }: { selections: readonly ProgramSelection[] }) {
  if (selections.length === 0) return <p className={layout.muted}>Henüz etkinlik yok.</p>;
  const events = [...selections].sort((a, b) => a.event_date.localeCompare(b.event_date));
  return (
    <ul className={styles.reviews}>
      {events.map((event) => (
        <li key={event.id}>
          <Link
            href={`/review/selections/${event.id}`}
            prefetch={false}
            className={`${styles.strong} ${styles.event_link}`}
          >
            {event.title}
          </Link>
          <span className={styles.unit}>{event.product_count} ürün</span>
          <span className={badge.badge}>{SELECTION_STATUS_LABELS[event.status]}</span>
          <time dateTime={event.event_date}>{formatDate(event.event_date)}</time>
        </li>
      ))}
    </ul>
  );
}

function ReviewList({ reviews }: { reviews: readonly ProgramReview[] }) {
  if (reviews.length === 0) return <p className={layout.muted}>Henüz inceleme yok.</p>;
  return (
    <ul className={styles.reviews}>
      {reviews.map((review) => {
        const approved = review.action === "published" || review.action === "revision_approved";
        return (
          <li key={review.id}>
            <span className={styles.product}>
              <span className={styles.strong}>{review.product_name}</span>
              {review.team_name ? <span className={styles.sub}>{review.team_name}</span> : null}
            </span>
            <span className={styles.unit}>{unitLabel(review.unit)}</span>
            <span className={approved ? `${badge.badge} ${badge.accent}` : badge.badge}>
              {approved ? "Onaylandı" : "Düzeltme istendi"}
            </span>
            <time dateTime={review.created_at}>{formatDate(review.created_at)}</time>
          </li>
        );
      })}
    </ul>
  );
}
