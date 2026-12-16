import Link from "next/link";
import type { CSSProperties } from "react";
import { ProductCard, productCardOverlayClass } from "@/shared/product-card/ProductCard";
import badge from "@/shared/ui/badge.module.css";
import { Breadcrumb } from "@/shared/ui/Breadcrumb";
import layout from "@/shared/ui/layout.module.css";
import { avatarMix, initials } from "../avatar";
import type { ProfileProductCard, PublicProfilePage } from "../public-profile";
import { ContributionTimeline } from "./ContributionTimeline";
import { type ProfileTab, ProfileTabs } from "./ProfileTabs";
import styles from "./PublicProfile.module.css";

export const NO_PRODUCTS_TEXT = "Henüz vitrinde ürünü yok.";

/**
 * Herkese açık katılımcı profili (T-111 · AC-7.1.1-01..04). DESIGN.md · Sayfa şablonları · Detay:
 * breadcrumb → başlık bloğu (avatar + ad + başlık) → kısa tanıtım → bölümler.
 * Fotoğraf şimdilik baş harflerle gösterilir (ayarlar önizlemesiyle aynı): `avatars` bucket'ı
 * ziyaretçiye kapalı, Tech Lead'e soruldu. E-posta ve telefon hiç gösterilmez (AC-7.1.1-05).
 *
 * T-112: `show_timeline` açıksa başlık ve tanıtımın altında "Profil" ve "Yolculuk" sekmeleri vardır;
 * kapalıysa sekme çubuğu çizilmez ve yalnızca profil bölümleri görünür.
 */
export function PublicProfile({
  page,
  tab = "profile",
}: {
  page: PublicProfilePage;
  tab?: ProfileTab;
}) {
  const { profile, timeline } = page;
  const full_name = `${profile.name} ${profile.surname}`.trim();
  const active: ProfileTab = timeline && tab === "journey" ? "journey" : "profile";

  return (
    <article className={layout.stack_loose}>
      <Breadcrumb items={[{ label: "Vitrin", href: "/" }, { label: full_name }]} />

      <header className={styles.header}>
        <span
          className={styles.avatar}
          aria-hidden="true"
          style={{ "--avatar-mix": avatarMix(profile.user_id) } as CSSProperties}
        >
          {initials(profile.name, profile.surname)}
        </span>
        <div className={styles.identity}>
          <h1 className={styles.name}>{full_name}</h1>
          {profile.headline ? <p className={styles.headline}>{profile.headline}</p> : null}
        </div>
      </header>

      {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}

      {timeline ? <ProfileTabs user_id={profile.user_id} active={active} /> : null}

      {active === "journey" && timeline ? (
        <section aria-labelledby="profile-journey-title" className={layout.stack}>
          <h2 id="profile-journey-title">Yolculuk</h2>
          <ContributionTimeline groups={timeline} />
        </section>
      ) : (
        <ProfileSections page={page} />
      )}
    </article>
  );
}

/** "Profil" sekmesi: T-111 bölümleri (dönemler, öne çıkan, ürünler). */
function ProfileSections({ page }: { page: PublicProfilePage }) {
  const { featured, products, archived, periods } = page;
  const has_products = featured.length + products.length + archived.length > 0;

  return (
    <div className={layout.stack_loose}>
      {periods.length > 0 ? (
        <section aria-labelledby="profile-periods-title" className={layout.stack_tight}>
          <h2 id="profile-periods-title">Dönemler</h2>
          <ul className={badge.badges}>
            {periods.map((period) => (
              <li key={period.id} className={badge.badge}>
                {period.name}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* T-113: yetkinlik rozetleri (show_badges) bu bölümün yeridir. */}

      {featured.length > 0 ? (
        <section aria-labelledby="profile-featured-title" className={layout.stack}>
          <h2 id="profile-featured-title">Öne çıkan</h2>
          <ProductList items={featured} />
        </section>
      ) : null}

      <section aria-labelledby="profile-products-title" className={layout.stack}>
        <h2 id="profile-products-title">Ürünler</h2>
        {has_products ? (
          products.length + archived.length > 0 ? (
            <ProductList items={[...products, ...archived]} />
          ) : null
        ) : (
          <p className={layout.muted}>{NO_PRODUCTS_TEXT}</p>
        )}
      </section>

      {/* T-113: "Birlikte çalıştıkları" (show_collaborators), T-115: iletişim isteği
          (accepts_contact_requests) bu bölümlerden sonra gelir. */}
    </div>
  );
}

/** Ortak ürün kartı değişmez: rol ve "Arşiv" rozeti kartın altındadır (koleksiyon kalıbı). */
function ProductList({ items }: { items: readonly ProfileProductCard[] }) {
  return (
    <ul className={styles.grid}>
      {items.map((item) => (
        <li key={item.product_id} className={styles.item}>
          <ProductCard
            product={item.card}
            period={item.period}
            overlay={
              <Link
                href={`/showcase/${item.slug}`}
                className={productCardOverlayClass}
                aria-label={`${item.card.name} ürününü incele`}
              />
            }
          />
          {item.role_label || item.archived ? (
            <p className={styles.meta}>
              {item.role_label ? (
                <span>
                  <span className="visually_hidden">Rolü: </span>
                  {item.role_label}
                </span>
              ) : null}
              {item.archived ? <span className={badge.badge}>Arşiv</span> : null}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
