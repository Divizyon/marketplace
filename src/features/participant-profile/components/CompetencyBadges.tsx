import Form from "next/form";
import { BADGE_PARAM, type BadgeKind, type CompetencyBadge } from "../competencies";
import { participantProfilePath } from "../paths";
import styles from "./CompetencyBadges.module.css";

type Props = {
  user_id: string;
  badges: readonly CompetencyBadge[];
  active: CompetencyBadge | null;
};

const GROUPS: readonly { kind: BadgeKind; label: string }[] = [
  { kind: "role", label: "Rol" },
  { kind: "technology", label: "Teknoloji" },
];

/**
 * Yetkinlik rozetleri (T-113 · AC-7.1.3-01..02). Tasarımcı kararı (17 Ara):
 * - Rozetler filtre işi gördüğü için düğmedir: vitrin filtresindeki hap görünümü, seçili hâlde
 *   `--color-tint-solid` zemin, amber halka, baştaki nokta ve 600 ağırlık; `aria-pressed`.
 * - Ad öne çıkar, "×3" ikincil renktedir.
 * - Rol ve teknoloji iki ayrı gruptur: solda grup adı, sağda haplar (filtre paneli kalıbı).
 * - Tek seçim: seçili rozete yeniden basmak filtreyi kaldırır.
 *
 * Her rozet kendi GET formudur: `next/form` basılan düğmenin değerini adrese eklemediği için
 * değer gizli alandadır. Filtre adreste tutulur (`?badge=role:frontend`), paylaşılabilir,
 * JavaScript olmadan da çalışır; `scroll={false}` ile sayfa kaymaz. Rozet yoksa bölüm
 * başlığıyla birlikte çizilmez.
 */
export function CompetencyBadges({ user_id, badges, active }: Props) {
  if (badges.length === 0) return null;
  const action = participantProfilePath(user_id);

  return (
    <section aria-labelledby="profile-badges-title" className={styles.section}>
      <h2 id="profile-badges-title">Yetkinlikler</h2>
      <div className={styles.groups}>
        {GROUPS.map(({ kind, label }) => {
          const items = badges.filter((b) => b.kind === kind);
          if (items.length === 0) return null;
          const label_id = `profile-badges-${kind}`;
          return (
            <div key={kind} role="group" aria-labelledby={label_id} className={styles.group}>
              <span id={label_id} className={styles.group_label}>
                {label}
              </span>
              <ul className={styles.list}>
                {items.map((badge) => {
                  const selected = active?.kind === badge.kind && active.code === badge.code;
                  return (
                    <li key={badge.code}>
                      <Form action={action} scroll={false} className={styles.form}>
                        {selected ? null : (
                          <input
                            type="hidden"
                            name={BADGE_PARAM}
                            value={`${badge.kind}:${badge.code}`}
                          />
                        )}
                        <button
                          type="submit"
                          className={styles.chip}
                          aria-pressed={selected}
                          aria-label={`${badge.label}, ${badge.product_count} ürün`}
                        >
                          <span>{badge.label}</span>
                          <span className={styles.count} aria-hidden="true">
                            ×{badge.product_count}
                          </span>
                        </button>
                      </Form>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
