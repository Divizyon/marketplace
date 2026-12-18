import type { CSSProperties } from "react";
import badge from "@/shared/ui/badge.module.css";
import type { PublicProfilePreview, PublicProfileProductPreview } from "../types";
import styles from "./ProfilePreview.module.css";

/** Avatar zemini: kişiye göre %18–46 arasından sabit oran (DESIGN.md · Avatar ve katılımcı). */
function avatarMix(key: string): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `${18 + (hash % 29)}%`;
}

function initials(name: string, surname: string): string {
  const letters = `${name.trim().charAt(0)}${surname.trim().charAt(0)}` || "?";
  return letters.toLocaleUpperCase("tr-TR");
}

/**
 * Ziyaretçinin göreceği profilin özeti (T-109 · AC-7.2.1-02). Veri `public_profiles` /
 * `public_profile_products` şeklindedir; tam profil sayfası T-111'de.
 * Fotoğraf şimdilik baş harflerle gösterilir: profil fotoğrafı gösterimi için dizayn kararı bekleniyor.
 */
export function ProfilePreview({
  profile,
  products,
}: {
  profile: PublicProfilePreview;
  products: PublicProfileProductPreview[];
}) {
  const full_name = `${profile.name} ${profile.surname}`.trim();

  return (
    <article className={styles.preview} aria-label="Ziyaretçi önizlemesi">
      <header className={styles.header}>
        <span
          className={styles.avatar}
          aria-hidden="true"
          style={{ "--avatar-mix": avatarMix(profile.user_id) } as CSSProperties}
        >
          {initials(profile.name, profile.surname)}
        </span>
        <div className={styles.identity}>
          <p className={styles.name}>{full_name}</p>
          {profile.headline ? <p className={styles.headline}>{profile.headline}</p> : null}
        </div>
      </header>

      {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}

      <section className={styles.section}>
        <h3 className={styles.section_title}>Dahil olduğu ürünler</h3>
        {products.length ? (
          <ul className={styles.products}>
            {products.map((product) => (
              <li key={product.product_id} className={styles.product}>
                <span className={styles.product_name}>{product.name}</span>
                {product.role_label ? (
                  <span className={styles.product_role}>{product.role_label}</span>
                ) : null}
                {product.status === "archived" ? <span className={badge.badge}>Arşiv</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>Vitrinde görünen bir ürünün yok.</p>
        )}
      </section>
    </article>
  );
}
