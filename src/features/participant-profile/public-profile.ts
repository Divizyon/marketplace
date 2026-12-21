import type { ProductCardData, ProductCardPlatform } from "@/shared/product-card/ProductCard";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { buildCollaborators, type Collaborator, type CollaboratorRow } from "./collaborators";
import {
  type BadgeFilter,
  type BadgeRow,
  buildBadges,
  type CompetencyBadge,
  resolveBadgeFilter,
} from "./competencies";
import { buildTimeline, type TimelineGroup, type TimelineRow } from "./timeline";

/** En fazla öne çıkan ürün sayısı (AC-7.1.1-04; veritabanında `position` 1–3). */
export const FEATURED_MAX = 3;

/**
 * Herkese açık profil: `marketplace.public_profiles` satırının sayfada kullanılan kısmı (#255).
 * Görünüm kapalı ve pasif profili hiç döndürmez. E-posta ve telefon görünümde yoktur ve seçilmez.
 * `avatar_url` fotoğrafın `avatars` bucket'ındaki adıdır; `show_photo` kapalıysa görünüm `null` döner.
 * Ziyaretçi imzalı URL'yi divizyon-veri #283'teki okuma kuralıyla alır.
 */
export type PublicProfile = {
  user_id: string;
  name: string;
  surname: string;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  show_periods: boolean;
  show_badges: boolean;
  show_collaborators: boolean;
  show_timeline: boolean;
  accepts_contact_requests: boolean;
};

/** Profildeki ürün kartı: ortak kartın verisi, kişinin bu üründeki rolü ve arşiv bilgisi. */
export type ProfileProductCard = {
  product_id: string;
  slug: string;
  role_label: string | null;
  archived: boolean;
  /** Ürünün dönemi; `show_periods` kapalıysa ya da dönemsizse `null`. */
  period: { name: string } | null;
  card: ProductCardData;
};

export type ProfilePeriod = { id: string; name: string; starts_on: string; ends_on: string };

export type PublicProfilePage = {
  profile: PublicProfile;
  /** Profil fotoğrafının imzalı adresi; yoksa ya da imzalanamadıysa `null` (baş harfler). */
  photo_url: string | null;
  /** Yetkinlik rozetleri (T-113), sıralı; `show_badges` kapalıysa ya da rozet yoksa boş. */
  badges: CompetencyBadge[];
  /**
   * Adresteki rozet filtresi (AC-7.1.3-02); kişinin rozetlerinden biri değilse `null`. Filtre
   * etkinken öne çıkanlar ayrı gösterilmez, ürünler `filtered` listesindedir.
   */
  active_badge: CompetencyBadge | null;
  /** Filtreye uyan ürünler: Yayında olanlar en yeni önce, arşivlenenler sonda. Filtre yoksa `null`. */
  filtered: ProfileProductCard[] | null;
  /** "Birlikte çalıştıkları" (T-113), en fazla 8 kişi; `show_collaborators` kapalıysa boş. */
  collaborators: Collaborator[];
  /** Sabitlenen Yayında ürünler, sırasıyla (en fazla 3). */
  featured: ProfileProductCard[];
  /** Öne çıkanlar dışındaki Yayında ürünler, en yeni yayın önce. */
  products: ProfileProductCard[];
  /** Arşivlendi ürünler: listenin sonunda, "Arşiv" rozetiyle (AC-7.1.1-03). */
  archived: ProfileProductCard[];
  /** Ürünlerin dönemleri, en yeni önce; `show_periods` kapalıysa boş. */
  periods: ProfilePeriod[];
  /** Katkı zaman çizelgesi (T-112); `show_timeline` kapalıysa `null` ve "Yolculuk" sekmesi yok. */
  timeline: TimelineGroup[] | null;
};

/** `marketplace.public_profile_products` satırı (görünüm kolonları tiplerde `null` olabilir). */
export type ProfileProductRow = {
  product_id: string | null;
  status: string | null;
  /** Rol kodu; rol rozeti filtresi bununla eşleşir (AC-7.1.3-02). */
  project_role: string | null;
  role_label: string | null;
  featured_position: number | null;
};

/** `marketplace.public_products` satırının kartta kullanılan kısmı. */
export type PublicProductRow = {
  id: string | null;
  slug: string | null;
  name: string | null;
  summary: string | null;
  category: string | null;
  maturity: string | null;
  platform: string | null;
  platforms: string[] | null;
  period_id: string | null;
  published_at: string | null;
};

export type PublicProfilePageInput = {
  profile: PublicProfile;
  memberships: readonly ProfileProductRow[];
  products: readonly PublicProductRow[];
  category_labels: ReadonlyMap<string, string>;
  /** Platform sözlüğü, sözlük sırasıyla. */
  platform_options: readonly ProductCardPlatform[];
  /** Dönemler, en yeni önce (`listPeriods`). `show_periods` kapalıysa boş verilebilir. */
  periods: readonly ProfilePeriod[];
  covers: ReadonlyMap<string, string | null>;
  /** Ürün logoları (T-156); logosu olmayan ürünün ikonu kapaktan çizilir. */
  logos?: ReadonlyMap<string, string | null>;
  /** `public_profile_timeline` satırları; `show_timeline` kapalıysa okunmaz (`null`). */
  timeline_rows: readonly TimelineRow[] | null;
  /** Profil fotoğrafı ve kişi fotoğrafları: bucket'taki ad → imzalı adres (yoksa `null`). */
  photos: ReadonlyMap<string, string | null>;
  /** `public_profile_badges` satırları; `show_badges` kapalıysa okunmaz (boş). */
  badge_rows: readonly BadgeRow[];
  /** `public_profile_collaborators` satırları; `show_collaborators` kapalıysa okunmaz (boş). */
  collaborator_rows: readonly CollaboratorRow[];
  /** Adresteki rozet filtresi (`parseBadgeParam`). */
  badge_filter: BadgeFilter | null;
  /**
   * Teknoloji rozeti filtresinde o teknolojiyi taşıyan ürünler (`public_product_technologies`).
   * Teknoloji filtresi yoksa okunmaz (`null`).
   */
  technology_product_ids: ReadonlySet<string> | null;
};

type Entry = {
  item: ProfileProductCard;
  published_at: string;
  position: number | null;
  project_role: string | null;
};

function isMaturity(value: string | null): value is Maturity {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value);
}

/** En yeni yayın önce; eşitlikte Türkçe ad sırası. */
function byNewest(a: Entry, b: Entry): number {
  if (a.published_at !== b.published_at) return a.published_at < b.published_at ? 1 : -1;
  return a.item.card.name.localeCompare(b.item.card.name, "tr-TR");
}

/**
 * Profil sayfasının verisini kurar (T-111 · AC-7.1.1-01..04). Saf fonksiyondur.
 * - Yalnızca `public_profile_products`'ta olan ürünler: görünüm gizlenen, taslak, incelemedeki ve
 *   yayından kaldırılan ürünleri zaten döndürmez.
 * - Öne çıkanlar yalnızca Yayında ürünlerden, `featured_position` sırasıyla; aynı ürün listede
 *   ikinci kez görünmez. Arşivlendi ürün sabitlenmiş olsa da listenin sonunda kalır.
 * - `show_periods` kapalıysa kartlarda ve "Dönemler" bölümünde dönem gösterilmez.
 * - Zaman çizelgesi (T-112) yalnızca profilde listelenen ürünlerden kurulur.
 * - Rozet filtresi (T-113 · AC-7.1.3-02) profilin kendi ürünlerini süzer: rol rozeti `project_role`,
 *   teknoloji rozeti `technology_product_ids` ile. Kişinin rozeti olmayan filtre yok sayılır.
 */
export function buildPublicProfilePage(input: PublicProfilePageInput): PublicProfilePage {
  const { profile } = input;
  const products = new Map(input.products.flatMap((p) => (p.id ? [[p.id, p] as const] : [])));
  const period_by_id = new Map(input.periods.map((p) => [p.id, p]));

  const published: Entry[] = [];
  const archived: Entry[] = [];
  const used_period_ids = new Set<string>();

  for (const membership of input.memberships) {
    const product = membership.product_id ? products.get(membership.product_id) : undefined;
    if (!product?.id || !product.slug || !product.name) continue;
    if (membership.status !== "published" && membership.status !== "archived") continue;

    const period =
      profile.show_periods && product.period_id ? period_by_id.get(product.period_id) : undefined;
    if (period) used_period_ids.add(period.id);

    const platform_codes = new Set(
      product.platforms?.length ? product.platforms : product.platform ? [product.platform] : [],
    );
    const entry: Entry = {
      published_at: product.published_at ?? "",
      position: membership.featured_position,
      project_role: membership.project_role,
      item: {
        product_id: product.id,
        slug: product.slug,
        role_label: membership.role_label,
        archived: membership.status === "archived",
        period: period ? { name: period.name } : null,
        card: {
          name: product.name,
          summary: product.summary ?? "",
          category: product.category
            ? (input.category_labels.get(product.category) ?? product.category)
            : "",
          maturity: isMaturity(product.maturity) ? product.maturity : null,
          platforms: input.platform_options.filter(({ code }) => platform_codes.has(code)),
          coverUrl: input.covers.get(product.id) ?? null,
          iconUrl: input.logos?.get(product.id) ?? null,
        },
      },
    };
    (entry.item.archived ? archived : published).push(entry);
  }

  const featured = published
    .filter((e) => e.position !== null)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .slice(0, FEATURED_MAX);
  const featured_ids = new Set(featured.map((e) => e.item.product_id));
  const listed = [...published, ...archived].map((e) => e.item);

  const badges = profile.show_badges ? buildBadges(input.badge_rows) : [];
  const active_badge = resolveBadgeFilter(input.badge_filter, badges);
  const matches = (e: Entry): boolean =>
    active_badge?.kind === "role"
      ? e.project_role === active_badge.code
      : (input.technology_product_ids?.has(e.item.product_id) ?? false);

  return {
    profile,
    photo_url: profile.avatar_url ? (input.photos.get(profile.avatar_url) ?? null) : null,
    badges,
    active_badge,
    filtered: active_badge
      ? [
          ...published.filter(matches).sort(byNewest),
          ...archived.filter(matches).sort(byNewest),
        ].map((e) => e.item)
      : null,
    collaborators: profile.show_collaborators
      ? buildCollaborators(input.collaborator_rows, input.photos)
      : [],
    featured: featured.map((e) => e.item),
    products: published
      .filter((e) => !featured_ids.has(e.item.product_id))
      .sort(byNewest)
      .map((e) => e.item),
    archived: archived.sort(byNewest).map((e) => e.item),
    periods: profile.show_periods ? input.periods.filter((p) => used_period_ids.has(p.id)) : [],
    timeline:
      profile.show_timeline && input.timeline_rows
        ? buildTimeline(
            input.timeline_rows,
            listed.map((item) => ({
              product_id: item.product_id,
              slug: item.slug,
              name: item.card.name,
              role_label: item.role_label,
              archived: item.archived,
            })),
          )
        : null,
  };
}
