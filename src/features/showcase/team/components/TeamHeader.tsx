import type { ReactNode } from "react";
import { TeamLogo } from "@/shared/team/TeamLogo";
import badge from "@/shared/ui/badge.module.css";
import { Breadcrumb } from "@/shared/ui/Breadcrumb";
import layout from "@/shared/ui/layout.module.css";
import type { PublicTeam, TeamPeriod } from "../types";
import styles from "./TeamHeader.module.css";

type Props = {
  team: PublicTeam;
  images: { logo_url: string | null; cover_url: string | null };
  /** En yeni dönem önce. */
  periods: readonly TeamPeriod[];
  /** Yetkiliye görünen eylemler; sayfadan verilir. */
  actions?: ReactNode;
};

/**
 * Ekip sayfasının başlığı (AC-7.3.1-01): kapak, logo, ad, dönemler ve hikâye. Programda olmayan
 * ekipte "Mezun ekip" rozeti ve son dönem görünür (AC-7.3.3-03). Hikâye düz metindir, satır
 * sonları korunur (AC-7.3.2-03).
 */
export function TeamHeader({ team, images, periods, actions }: Props) {
  return (
    <header className={styles.header}>
      <Breadcrumb items={[{ label: "Keşfet", href: "/" }, { label: team.name }]} />
      {images.cover_url ? (
        // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={images.cover_url} alt="" className={styles.cover} />
      ) : null}
      <div className={styles.identity}>
        <span className={styles.logo}>
          <TeamLogo name={team.name} url={images.logo_url} />
        </span>
        <div className={styles.text}>
          <h1 className={styles.name}>{team.name}</h1>
          {!team.is_active ? (
            <p className={layout.row}>
              <span className={`${badge.badge} ${badge.accent}`}>Mezun ekip</span>
              {periods[0] ? (
                <span className={`${layout.small} ${layout.muted}`}>
                  Son dönem: {periods[0].name}
                </span>
              ) : null}
            </p>
          ) : null}
          {periods.length > 0 ? (
            <ul className={badge.badges} aria-label="Ekibin dönemleri">
              {periods.map(({ id, name }) => (
                <li key={id} className={badge.badge}>
                  {name}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
      {team.story ? <p className={styles.story}>{team.story}</p> : null}
    </header>
  );
}
