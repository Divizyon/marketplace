/**
 * Yetkinlik rozetleri (T-113 · AC-7.1.3-01..02). Veri `marketplace.public_profile_badges`
 * görünümündendir (divizyon-veri #255): rollerden ve teknoloji etiketlerinden otomatik hesaplanır,
 * yalnızca Yayında ve Arşivlendi ürünler sayılır, `show_badges` kapalıysa görünüm boş döner.
 * Elle rozet yoktur. Saf modül: sunucu ve istemci kodu import edebilir.
 */
import { participantProfilePath } from "./paths";

export type BadgeKind = "role" | "technology";

/** Adresteki rozet filtresinin parametresi: `?badge=role:frontend`. */
export const BADGE_PARAM = "badge";

/** `public_profile_badges` satırı (görünüm kolonları tiplerde `null` olabilir). */
export type BadgeRow = {
  kind: string | null;
  code: string | null;
  label: string | null;
  position: number | null;
  product_count: number | null;
};

export type CompetencyBadge = {
  kind: BadgeKind;
  code: string;
  label: string;
  product_count: number;
};

export type BadgeFilter = { kind: BadgeKind; code: string };

/** Sözlük kodları kısa ve düz metindir; daha uzun ya da tuhaf değer veritabanına gitmez. */
const CODE_PATTERN = /^[\p{L}\p{N}_.-]{1,64}$/u;

function isBadgeKind(value: string | null): value is BadgeKind {
  return value === "role" || value === "technology";
}

/**
 * Görünümün sırası garanti değildir: önce ürün sayısı (çoktan aza), sonra `position`, eşitlikte
 * Türkçe ad sırası. Eksik ya da tanınmayan satır ve ürünü olmayan rozet atlanır.
 */
export function buildBadges(rows: readonly BadgeRow[]): CompetencyBadge[] {
  const seen = new Set<string>();
  const entries: { badge: CompetencyBadge; position: number }[] = [];

  for (const row of rows) {
    if (!isBadgeKind(row.kind) || !row.code) continue;
    const label = row.label?.trim();
    const count = row.product_count ?? 0;
    if (!label || count < 1) continue;
    const key = `${row.kind}:${row.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      badge: { kind: row.kind, code: row.code, label, product_count: count },
      position: row.position ?? Number.MAX_SAFE_INTEGER,
    });
  }

  return entries
    .sort(
      (a, b) =>
        b.badge.product_count - a.badge.product_count ||
        a.position - b.position ||
        a.badge.label.localeCompare(b.badge.label, "tr-TR"),
    )
    .map((e) => e.badge);
}

/** Ekranda görünen metin: "Frontend ×3". */
export function badgeText(badge: CompetencyBadge): string {
  return `${badge.label} ×${badge.product_count}`;
}

/**
 * Rozetin süzdüğü profil adresi; `null` filtresiz profildir ("Filtreyi temizle"). Filtre "Profil"
 * sekmesindedir, sekme parametresi taşınmaz. İki nokta okunaklı kalsın diye yalnızca kod kodlanır.
 */
export function profileBadgeHref(user_id: string, filter: BadgeFilter | null): string {
  const path = participantProfilePath(user_id);
  if (!filter) return path;
  return `${path}?${BADGE_PARAM}=${filter.kind}:${encodeURIComponent(filter.code)}`;
}

/** Adresteki `badge` değeri; biçimi bozuksa ya da birden fazla verilmişse filtre yoktur. */
export function parseBadgeParam(value: string | string[] | undefined): BadgeFilter | null {
  if (typeof value !== "string") return null;
  const separator = value.indexOf(":");
  if (separator < 0) return null;
  const kind = value.slice(0, separator);
  const code = value.slice(separator + 1);
  if (!isBadgeKind(kind) || !CODE_PATTERN.test(code)) return null;
  return { kind, code };
}

/**
 * Filtre yalnızca kişinin kendi rozetlerinden biriyse geçerlidir; değilse (rozet kalktı, bölüm
 * kapalı, elle yazılmış adres) yok sayılır ve profil süzülmeden gösterilir.
 */
export function resolveBadgeFilter(
  filter: BadgeFilter | null,
  badges: readonly CompetencyBadge[],
): CompetencyBadge | null {
  if (!filter) return null;
  return badges.find((b) => b.kind === filter.kind && b.code === filter.code) ?? null;
}
