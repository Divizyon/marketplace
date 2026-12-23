import Link from "next/link";
import { participantProfilePath } from "../paths";
import { ProfileTabIndicator } from "./ProfileTabIndicator";
import styles from "./ProfileTabs.module.css";

/** Profil sekmeleri (T-112, T-194). Seçili sekme adreste: `?tab=collections`, `?tab=journey`. */
export type ProfileTab = "profile" | "collections" | "journey";

const TAB_LABELS: Record<ProfileTab, string> = {
  profile: "Ürünler",
  collections: "Koleksiyonlar",
  journey: "Yolculuk",
};

/** Adresteki `tab` değeri; bilinmeyen ya da eksik değer "Ürünler" sekmesidir. */
export function parseProfileTab(value: string | string[] | undefined): ProfileTab {
  return value === "journey" || value === "collections" ? value : "profile";
}

export function profileTabHref(user_id: string, tab: ProfileTab): string {
  const path = participantProfilePath(user_id);
  return tab === "profile" ? path : `${path}?tab=${tab}`;
}

/**
 * Sekmeler bağlantıdır: sayfa sunucuda çizilir, adres paylaşılabilir, JavaScript olmadan çalışır.
 * Görünüm ayrı haplardır (DESIGN.md · Sayfa şablonları · Profil); seçili sekme `aria-current="page"`.
 */
export function ProfileTabs({
  user_id,
  tabs,
  active,
}: {
  user_id: string;
  /** Verisi olan sekmeler, sırasıyla. */
  tabs: readonly ProfileTab[];
  active: ProfileTab;
}) {
  return (
    <nav aria-label="Profil bölümleri">
      <ul className={styles.tabs}>
        {tabs.map((tab) => (
          <li key={tab} className={styles.item}>
            <Link
              href={profileTabHref(user_id, tab)}
              className={styles.tab}
              aria-current={tab === active ? "page" : undefined}
              scroll={false}
            >
              {tab === active ? <ProfileTabIndicator className={styles.indicator} /> : null}
              <span className={styles.label}>{TAB_LABELS[tab]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
