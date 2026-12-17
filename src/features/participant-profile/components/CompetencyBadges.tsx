import Link from "next/link";
import { badgeText, type CompetencyBadge, profileBadgeHref } from "../competencies";
import styles from "./CompetencyBadges.module.css";

type Props = {
  user_id: string;
  badges: readonly CompetencyBadge[];
  active: CompetencyBadge | null;
};

/**
 * Yetkinlik rozetleri (T-113 · AC-7.1.3-01..02). Her rozet profilin ürünlerini süzen bir
 * bağlantıdır; filtre adreste tutulur (`?badge=role:frontend`), paylaşılabilir ve JavaScript
 * olmadan çalışır. Seçili rozete yeniden basmak filtreyi kaldırır. Seçili rozet `aria-current`
 * ile işaretlenir, görünümde amber halka ve baştaki noktayla ayrışır (yalnızca renkle değil).
 * Rozet yoksa bölüm başlığıyla birlikte çizilmez.
 *
 * Dizayn kararı gerekti: yetkinlik rozeti. Tasarımcının yanıtına kadar vitrin filtresindeki hap
 * düğme görünümü kullanılır (DESIGN.md · Filtre); rol ve teknoloji rozetleri tek listededir.
 */
export function CompetencyBadges({ user_id, badges, active }: Props) {
  if (badges.length === 0) return null;

  return (
    <section aria-labelledby="profile-badges-title" className={styles.section}>
      <h2 id="profile-badges-title">Yetkinlikler</h2>
      <ul className={styles.list}>
        {badges.map((badge) => {
          const selected = active?.kind === badge.kind && active.code === badge.code;
          return (
            <li key={`${badge.kind}:${badge.code}`}>
              <Link
                href={profileBadgeHref(user_id, selected ? null : badge)}
                className={styles.chip}
                aria-current={selected ? "true" : undefined}
                aria-label={`${badge.label}: ${badge.product_count} ürün${
                  selected ? ", filtreyi kaldır" : ", ürünleri filtrele"
                }`}
                scroll={false}
              >
                {badgeText(badge)}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
