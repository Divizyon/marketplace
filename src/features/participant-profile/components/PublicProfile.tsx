import Link from "next/link";
import { UNITS } from "@/shared/units/units";
import { buttonClass } from "@/shared/ui/Button";
import { ContactRequestButton } from "../contact/components/ContactRequestButton";
import type { SendContactRequestAction } from "../contact/types";
import { PROFILE_SETTINGS_PATH } from "../paths";
import type { PublicProfilePage } from "../public-profile";
import { ProfileShareCardActions } from "../share-kit/components/ProfileShareCardActions";
import { Collaborators } from "./Collaborators";
import { ContributionTimeline } from "./ContributionTimeline";
import { ProfileAvatar } from "./ProfileAvatar";
import { ProfileCollections } from "./ProfileCollections";
import { ProfileProducts } from "./ProfileProducts";
import { type ProfileTab, ProfileTabs } from "./ProfileTabs";
import actions from "./profile_actions.module.css";
import styles from "./PublicProfile.module.css";

/**
 * Herkese açık katılımcı profili (T-111 · AC-7.1.1-01..05, T-194 tasarımı; DESIGN.md · Sayfa
 * şablonları · Profil): amber şerit ve avatar, ad ve bilgi satırı, "Hakkında", işlemler, sayılar,
 * sekmeler, "Birlikte çalıştıkları". HTML sırası mobil sıradır; masaüstünde CSS ızgarası "Hakkında"
 * ve "Birlikte çalıştıkları"nı sol sütuna alır.
 *
 * Sekmeler: Ürünler, Koleksiyonlar (en az bir koleksiyon varsa), Yolculuk (`show_timeline` açıksa).
 * Verisi olmayan sekmenin adresi Ürünler'i açar. E-posta ve telefon hiç gösterilmez (AC-7.1.1-02).
 */
export function PublicProfile({
  page,
  tab = "profile",
  is_owner = false,
  short_code = null,
  contact_action,
}: {
  page: PublicProfilePage;
  tab?: ProfileTab;
  is_owner?: boolean;
  short_code?: string | null;
  contact_action?: SendContactRequestAction;
}) {
  const { profile, timeline, collections, periods, collaborators } = page;
  const full_name = `${profile.name} ${profile.surname}`.trim();
  const unit = UNITS.find((u) => u.code === page.unit);

  const tabs: ProfileTab[] = ["profile"];
  if (collections.length > 0) tabs.push("collections");
  if (timeline) tabs.push("journey");
  const active = tabs.includes(tab) ? tab : "profile";

  const meta = [
    profile.headline,
    unit ? `${unit.label} birimi` : null,
    periods[0] ? periodText(periods[0].name) : null,
  ].filter(Boolean);
  const has_about = Boolean(profile.bio || unit || periods.length > 0);
  const stats = [
    [page.featured.length + page.products.length + page.archived.length, "ürün"],
    [collections.length, "koleksiyon"],
    // Dönemlerini gizleyen kişide sayı da gösterilmez.
    ...(profile.show_periods ? [[periods.length, "dönem"]] : []),
  ] as [number, string][];

  return (
    <article className={styles.page} data-aside={has_about || collaborators.length > 0}>
      <div className={styles.band}>
        {unit ? (
          <p className={styles.unit}>
            <span className={styles.unit_icon} aria-hidden>
              <unit.Icon size={18} />
            </span>
            <span>
              <span className={styles.unit_label}>Birim</span>
              <span className={styles.unit_name}>{unit.label}</span>
            </span>
          </p>
        ) : null}
      </div>

      <header className={styles.header}>
        <span className={styles.avatar}>
          <ProfileAvatar
            user_id={profile.user_id}
            name={profile.name}
            surname={profile.surname}
            src={page.photo_url}
          />
        </span>
        <div className={styles.identity}>
          <h1 className={styles.name}>{full_name}</h1>
          {meta.length > 0 ? <p className={styles.meta}>{meta.join(" · ")}</p> : null}
        </div>
      </header>

      {has_about ? (
        <section aria-labelledby="profile-about-title" className={`${styles.card} ${styles.about}`}>
          <h2 id="profile-about-title">Hakkında</h2>
          {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}
          <dl className={styles.facts}>
            {unit ? (
              <div>
                <dt>Birim</dt>
                <dd>{unit.label}</dd>
              </div>
            ) : null}
            {periods.length > 0 ? (
              <div>
                <dt>Dönem</dt>
                <dd>
                  {periods
                    .map((p) => p.name)
                    .reverse()
                    .join(", ")}
                </dd>
              </div>
            ) : null}
          </dl>
        </section>
      ) : null}

      <div className={styles.actions}>
        <ProfileShareCardActions user_id={profile.user_id} short_code={short_code} />
        {is_owner ? (
          <Link
            href={PROFILE_SETTINGS_PATH}
            className={buttonClass({ variant: "secondary", className: actions.inverse })}
          >
            Profili düzenle
          </Link>
        ) : profile.accepts_contact_requests && contact_action ? (
          <ContactRequestButton
            recipient_id={profile.user_id}
            recipient_name={full_name}
            action={contact_action}
          />
        ) : null}
      </div>

      <div className={styles.main}>
        <ul className={styles.stats} aria-label="Sayılarla">
          {stats.map(([count, label]) => (
            <li key={label} className={styles.stat} data-zero={count === 0 || undefined}>
              <span className={styles.stat_count}>{count}</span> <span>{label}</span>
            </li>
          ))}
        </ul>

        {tabs.length > 1 ? (
          <ProfileTabs user_id={profile.user_id} tabs={tabs} active={active} />
        ) : null}

        {active === "journey" && timeline ? (
          <section aria-label="Yolculuk">
            <ContributionTimeline groups={timeline} />
          </section>
        ) : active === "collections" ? (
          <ProfileCollections collections={collections} />
        ) : (
          <ProfileProducts page={page} />
        )}
      </div>

      {collaborators.length > 0 ? (
        <div className={`${styles.card} ${styles.people}`}>
          <Collaborators people={collaborators} />
        </div>
      ) : null}
    </article>
  );
}

/** "2026 Bahar" → "2026 Bahar dönemi"; adında zaten "dönem" geçiyorsa olduğu gibi kalır. */
function periodText(name: string): string {
  return name.toLocaleLowerCase("tr-TR").includes("dönem") ? name : `${name} dönemi`;
}
