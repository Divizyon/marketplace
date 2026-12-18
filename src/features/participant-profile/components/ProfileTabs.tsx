import Link from "next/link";
import { participantProfilePath } from "../paths";
import { ProfileTabIndicator } from "./ProfileTabIndicator";
import styles from "./ProfileTabs.module.css";

/** Profil sekmeleri (T-112). Seçili sekme adreste tutulur: `?tab=journey`. */
export type ProfileTab = "profile" | "journey";

const TABS: readonly { tab: ProfileTab; label: string }[] = [
  { tab: "profile", label: "Profil" },
  { tab: "journey", label: "Yolculuk" },
];

/** Adresteki `tab` değeri; bilinmeyen ya da eksik değer "Profil" sekmesidir. */
export function parseProfileTab(value: string | string[] | undefined): ProfileTab {
  return value === "journey" ? "journey" : "profile";
}

export function profileTabHref(user_id: string, tab: ProfileTab): string {
  const path = participantProfilePath(user_id);
  return tab === "profile" ? path : `${path}?tab=${tab}`;
}

/**
 * Sekmeler bağlantıdır: sayfa sunucuda çizilir, adres paylaşılabilir, JavaScript olmadan çalışır.
 * Görünüm segment kontrolüdür (DESIGN.md · Segment kontrolü); seçili sekme `aria-current="page"`.
 * Dizayn kararı gerekti: profil sekmeleri (DESIGN.md'de sekme bileşeni yok).
 */
export function ProfileTabs({ user_id, active }: { user_id: string; active: ProfileTab }) {
  return (
    <nav aria-label="Profil bölümleri">
      <ul className={styles.tabs}>
        {TABS.map(({ tab, label }) => (
          <li key={tab} className={styles.item}>
            <Link
              href={profileTabHref(user_id, tab)}
              className={styles.tab}
              aria-current={tab === active ? "page" : undefined}
              scroll={false}
            >
              {tab === active ? <ProfileTabIndicator className={styles.indicator} /> : null}
              <span className={styles.label}>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
