import { Eye } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import type { TopTeam } from "../catalog";
import { team_href } from "../team/links";
import styles from "./TopChart.module.css";

/** Trendler'de ziyaret sırasının altındaki "Öne çıkan ekipler" (DESIGN.md · Top listeler). */
export function TopTeams({ teams }: { teams: readonly TopTeam[] }) {
  if (teams.length === 0) return null;
  return (
    <section aria-labelledby="one-cikan-ekipler" className={styles.section}>
      <h2 id="one-cikan-ekipler">Öne çıkan ekipler</h2>
      <p>Son 30 gün: ürünleri toplamda en çok ziyaret edilen ekipler.</p>
      <ol
        role="list"
        className={styles.list}
        style={{ "--rows": Math.ceil(teams.length / 2) } as CSSProperties}
      >
        {teams.map((team, index) => (
          <li key={team.slug} className={styles.item} style={{ "--i": index } as CSSProperties}>
            <Link
              href={team_href(team.slug)}
              prefetch={false}
              className={styles.row}
              aria-label={`${index + 1}. ${team.name} sayfasını aç, ${team.views} ziyaret`}
            >
              <span className={styles.rank} data-top={index < 3 ? "" : undefined} aria-hidden>
                {index + 1}
              </span>
              <AppIcon className={styles.icon} name={team.name} />
              <span className={styles.text}>
                <span className={styles.name}>{team.name}</span>
                <span className={styles.category}>{team.products} ürün</span>
                <span className={styles.detail}>
                  <Eye size={12} strokeWidth={2.4} className={styles.detail_icon} aria-hidden />
                  {team.views.toLocaleString("tr-TR")} ziyaret
                </span>
              </span>
              <span className={styles.get} aria-hidden>
                İncele
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
