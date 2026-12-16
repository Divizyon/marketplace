import type { ProductCardData, ProductCardPlatform } from "@/shared/product-card/ProductCard";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { buildTimeline, type TimelineGroup, type TimelineRow } from "./timeline";

/** En fazla öne çıkan ürün sayısı (AC-7.1.1; veritabanında `position` 1–3). */
export const FEATURED_MAX = 3;

/**
 * Herkese açık profil: `marketplace.public_profiles` satırının sayfada kullanılan kısmı (#255).
 * Görünüm kapalı ve pasif profili hiç döndürmez. E-posta ve telefon görünümde yoktur ve seçilmez.
 * Fotoğraf şimdilik gösterilmez (baş harfler): `avatars` bucket'ı ziyaretçiye kapalı, Tech Lead'e soruldu.
 */
export type PublicProfile = {
  user_id: string;
  name: string;
  surname: string;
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
  /** Sabitlenen Yayında ürünler, sırasıyla (en fazla 3). */
  featured: ProfileProductCard[];
  /** Öne çıkanlar dışındaki Yayında ürünler, en yeni yayın önce. */
  products: ProfileProductCard[];
  /** Arşivlendi ürünler: listenin sonunda, "Arşiv" rozetiyle (AC-7.1.1). */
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
  /** `public_profile_timeline` satırları; `show_timeline` kapalıysa okunmaz (`null`). */
  timeline_rows: readonly TimelineRow[] | null;
};

type Entry = { item: ProfileProductCard; published_at: string; position: number | null };

function isMaturity(value: string | null): value is Maturity {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value);
}

/** En yeni yayın önce; eşitlikte Türkçe ad sırası. */
function byNewest(a: Entry, b: Entry): number {
  if (a.published_at !== b.published_at) return a.published_at < b.published_at ? 1 : -1;
  return a.item.card.name.localeCompare(b.item.card.name, "tr-TR");
}

/**
 * Profil sayfasının verisini kurar (T-111 · AC-7.1.1-01..03). Saf fonksiyondur.
 * - Yalnızca `public_profile_products`'ta olan ürünler: görünüm gizlenen, taslak, incelemedeki ve
 *   yayından kaldırılan ürünleri zaten döndürmez.
 * - Öne çıkanlar yalnızca Yayında ürünlerden, `featured_position` sırasıyla; aynı ürün listede
 *   ikinci kez görünmez. Arşivlendi ürün sabitlenmiş olsa da listenin sonunda kalır.
 * - `show_periods` kapalıysa kartlarda ve "Dönemler" bölümünde dönem gösterilmez.
 * - Zaman çizelgesi (T-112) yalnızca profilde listelenen ürünlerden kurulur.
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

  return {
    profile,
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
