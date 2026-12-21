import Link from "next/link";
import { ProductTile } from "@/shared/product-card/ProductTile";
import { ProductCard, productCardOverlayClass } from "@/shared/product-card/ProductCard";
import badge from "@/shared/ui/badge.module.css";
import { Breadcrumb } from "@/shared/ui/Breadcrumb";
import { buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { profileBadgeHref } from "../competencies";
import type { ProfileProductCard, PublicProfilePage } from "../public-profile";
import { Collaborators } from "./Collaborators";
import { CompetencyBadges } from "./CompetencyBadges";
import { ContributionTimeline } from "./ContributionTimeline";
import { ProfileAvatar } from "./ProfileAvatar";
import { type ProfileTab, ProfileTabs } from "./ProfileTabs";
import { ContactRequestForm } from "../contact/components/ContactRequestForm";
import type { SendContactRequestAction } from "../contact/types";
import { ProfileShareCardActions } from "../share-kit/components/ProfileShareCardActions";
import styles from "./PublicProfile.module.css";

export const NO_PRODUCTS_TEXT = "Henüz vitrinde ürünü yok.";
export const NO_FILTERED_PRODUCTS_TEXT = "Bu yetkinlikle eşleşen ürün yok.";

/**
 * Herkese açık katılımcı profili (T-111 · AC-7.1.1-01..05). DESIGN.md · Sayfa şablonları · Detay:
 * breadcrumb → başlık bloğu (avatar + ad + başlık) → kısa tanıtım → bölümler.
 * Fotoğraf `show_photo` açıksa imzalı adresle, yoksa baş harflerle gösterilir (divizyon-veri #283).
 * E-posta ve telefon hiç gösterilmez (AC-7.1.1-02).
 *
 * T-112: `show_timeline` açıksa başlık ve tanıtımın altında "Profil" ve "Yolculuk" sekmeleri vardır;
 * kapalıysa sekme çubuğu çizilmez ve yalnızca profil bölümleri görünür.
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
  const { profile, timeline } = page;
  const full_name = `${profile.name} ${profile.surname}`.trim();
  const active: ProfileTab = timeline && tab === "journey" ? "journey" : "profile";

  return (
    <article className={styles.page}>
      <Breadcrumb items={[{ label: "Vitrin", href: "/" }, { label: full_name }]} />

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
          {profile.headline ? <p className={styles.headline}>{profile.headline}</p> : null}
          {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}
        </div>
      </header>

      {is_owner ? (
        <ProfileShareCardActions user_id={profile.user_id} short_code={short_code} />
      ) : null}

      {timeline ? (
        <div className={styles.tabs}>
          <ProfileTabs user_id={profile.user_id} active={active} />
        </div>
      ) : null}

      {active === "journey" && timeline ? (
        <section aria-labelledby="profile-journey-title" className={styles.body}>
          <h2 id="profile-journey-title">Yolculuk</h2>
          <ContributionTimeline groups={timeline} />
        </section>
      ) : (
        <ProfileSections page={page} contact_action={contact_action} />
      )}
    </article>
  );
}

/**
 * "Profil" sekmesi. Bölüm sırası (tasarımcı kararı, 17 Ara): Dönemler → Öne çıkan → Yetkinlikler →
 * Ürünler → Birlikte çalıştıkları; rozetler süzdükleri listenin hemen üstündedir. Verisi olmayan
 * bölüm başlığıyla birlikte çizilmez.
 *
 * Rozet filtresi (T-113 · AC-7.1.3-02) yalnızca "Ürünler" listesini değiştirir: başlık aynı kalır,
 * yanında "Frontend · 3 ürün" özeti (`aria-live="polite"`, sayı değişince duyurulur) ve "Filtreyi
 * temizle" metin butonu gelir. Üstteki bölümler yerinde kalır; rozete basınca sayfa kaymaz.
 */
function ProfileSections({
  page,
  contact_action,
}: {
  page: PublicProfilePage;
  contact_action?: SendContactRequestAction;
}) {
  const { featured, products, archived, periods, active_badge, filtered } = page;
  const has_products = featured.length + products.length + archived.length > 0;
  const listed = active_badge && filtered ? filtered : [...products, ...archived];
  // Bütün ürünleri öne çıkanda olan kişide filtre yokken "Ürünler" boş başlık olarak kalmaz.
  const show_products = !has_products || listed.length > 0 || active_badge !== null;
  const clear_href = profileBadgeHref(page.profile.user_id, null);

  return (
    <div className={styles.body}>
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

      {featured.length > 0 ? (
        <section aria-labelledby="profile-featured-title" className={layout.stack}>
          <h2 id="profile-featured-title">Öne çıkan</h2>
          <ProductList items={featured} featured />
        </section>
      ) : null}

      <CompetencyBadges user_id={page.profile.user_id} badges={page.badges} active={active_badge} />

      {show_products ? (
        <section aria-labelledby="profile-products-title" className={layout.stack}>
          <div className={styles.products_head}>
            <h2 id="profile-products-title">Ürünler</h2>
            <p className={styles.filter_summary} aria-live="polite">
              {active_badge && filtered ? `${active_badge.label} · ${filtered.length} ürün` : null}
            </p>
            {active_badge && listed.length > 0 ? <ClearFilter href={clear_href} /> : null}
          </div>
          {!has_products ? (
            <p className={layout.muted}>{NO_PRODUCTS_TEXT}</p>
          ) : listed.length > 0 ? (
            <ProductList items={listed} />
          ) : (
            <p className={`${layout.muted} ${styles.empty}`}>
              {NO_FILTERED_PRODUCTS_TEXT} <ClearFilter href={clear_href} />
            </p>
          )}
        </section>
      ) : null}

      <Collaborators people={page.collaborators} />

      {page.profile.accepts_contact_requests && contact_action ? (
        <ContactRequestForm
          recipient_id={page.profile.user_id}
          recipient_name={`${page.profile.name} ${page.profile.surname}`.trim()}
          action={contact_action}
        />
      ) : null}
    </div>
  );
}

function ClearFilter({ href }: { href: string }) {
  return (
    <Link href={href} className={buttonClass({ variant: "text" })} scroll={false}>
      Filtreyi temizle
    </Link>
  );
}

/**
 * Ürünler uygulama satırıdır; rol ve "Arşiv" rozeti satırın altındadır.
 *
 * `featured`: öne çıkanlar vitrinin büyük kartlarıyla (ProductTile) dizilir (AC-7.1.1-04). Sütun
 * sayısı ürün sayısına göre CSS'tedir (`data-count`); mobilde yatay kayan raftır.
 */
function ProductList({
  items,
  featured = false,
}: {
  items: readonly ProfileProductCard[];
  featured?: boolean;
}) {
  return (
    <ul
      className={featured ? styles.featured : styles.grid}
      data-count={featured ? items.length : undefined}
    >
      {items.map((item) => (
        <li key={item.product_id} className={styles.item}>
          {featured ? (
            <ProductTile
              product={{ ...item.card, slug: item.slug }}
              coverUrl={item.card.coverUrl}
              iconUrl={item.card.iconUrl}
            />
          ) : (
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
          )}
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
