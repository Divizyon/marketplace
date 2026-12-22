import { Eye } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { CoverImage } from "@/shared/product-card/CoverImage";
import { toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import type { TopTeam } from "../catalog";
import { team_href } from "../team/links";
import styles from "./TopTeams.module.css";

/**
 * Ürün satırı. Ürünün adını taşıyan ekipte ("Kara Masal Ekibi" · "Kara Masal") aynı ad ikinci kez
 * yazılmaz, yalnız ürün sayısı kalır.
 */
function productsLine({ name, products, top }: TopTeam) {
  const [team, product] = [name, top.name].map((s) => s.trim().toLocaleLowerCase("tr"));
  if (team.startsWith(product) || product.startsWith(team)) return `${products} ürün`;
  return products > 1 ? `${top.name} ve ${products - 1} ürün daha` : top.name;
}

/**
 * "En çok bakılan ekipler" (DESIGN.md · Top listeler): ekip profil kartları. Kapak, ekibin en çok
 * ziyaret edilen ürünündendir; birinci ekibin kartı iki sütun kaplar. Kart ekip sayfasını açar.
 */
export function TopTeams({
  teams,
  covers,
}: {
  teams: readonly TopTeam[];
  covers: ReadonlyMap<string, string | null>;
}) {
  return (
    <ol role="list" className={styles.grid}>
      {teams.map((team, index) => {
        const cover = covers.get(team.top.id);
        const views = team.views.toLocaleString("tr-TR");
        return (
          <li
            key={team.slug}
            className={styles.item}
            style={{ "--i": Math.min(index, 10) } as CSSProperties}
          >
            <Link
              href={team_href(team.slug)}
              prefetch={false}
              className={styles.card}
              aria-label={`${index + 1}. ${team.name} sayfasını aç, ${views} ziyaret`}
            >
              <span
                className={`${styles.cover} ${tone.tone}`}
                data-tone={toneOf(team.top.name)}
                aria-hidden
              >
                {cover ? <CoverImage src={cover} fallback={null} /> : null}
              </span>
              <span className={styles.body}>
                <AppIcon className={styles.icon} name={team.name} />
                <span className={styles.place} aria-hidden>
                  {index + 1}
                </span>
                <span className={styles.name}>{team.name}</span>
                <span className={styles.products}>{productsLine(team)}</span>
                <span className={styles.views}>
                  <Eye size={14} strokeWidth={2.4} aria-hidden />
                  {views} ziyaret
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
