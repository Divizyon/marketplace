import { Clapperboard, Code2, Film, LayoutGrid, type LucideIcon } from "lucide-react";

/**
 * Birimler (T-145): Yazılım, Yeni Medya, Animasyon. Kod ve sıra divizyon-veri #306'daki
 * `marketplace.units` satırlarıyla aynıdır; ad ve ikon arayüzündür (sabit, tablo okunmaz).
 * Ürünün birimi kategorisinden okunur (`categories.unit`). Saf modül: sunucu ve istemci kullanır.
 */
export const UNITS = [
  { code: "yazilim", label: "Yazılım", Icon: Code2 },
  { code: "yeni_medya", label: "Yeni Medya", Icon: Clapperboard },
  { code: "animasyon", label: "Animasyon", Icon: Film },
] as const satisfies readonly { code: string; label: string; Icon: LucideIcon }[];

export type UnitCode = (typeof UNITS)[number]["code"];

/** "Tümü" satırı: birim seçilmemiş hâl. */
export const ALL_UNITS = { label: "Tümü", Icon: LayoutGrid } as const;

/** Adres parametresi: `?birim=yazilim`. */
export const UNIT_PARAM = "birim";
/** `?birim=tumu`: seçimi temizler (proxy çerezi siler, parametreyi adresten atar). */
export const UNIT_ALL = "tumu";
/** Seçimi sayfalar arasında taşıyan çerez. Tercihtir, gizli değildir: istemci de okur. */
export const UNIT_COOKIE = "birim";
export const UNIT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Birim seçimine göre süzülen sayfalar; başka sayfada birim seçmek vitrine götürür. */
export const UNIT_PAGES = ["/", "/categories", "/top"] as const;

export function isUnitCode(value: unknown): value is UnitCode {
  return typeof value === "string" && UNITS.some((unit) => unit.code === value);
}

export function unitLabel(code: string | null | undefined): string | null {
  return UNITS.find((unit) => unit.code === code)?.label ?? null;
}

type Raw = string | string[] | null | undefined;
const first = (value: Raw) => (Array.isArray(value) ? value[0] : value);

/**
 * Seçili birim: önce adres, yoksa çerez. `?birim=tumu` çerezi yok sayar (Tümü). Geçersiz
 * değer atılır: adresteki bozuk değer çereze düşer, bozuk çerez Tümü sayılır.
 */
export function resolveUnit(param: Raw, cookie: string | null | undefined): UnitCode | null {
  const value = first(param);
  if (value === UNIT_ALL) return null;
  if (isUnitCode(value)) return value;
  return isUnitCode(cookie) ? cookie : null;
}

/** `document.cookie` metninden birim çerezi. */
export function readUnitCookie(cookieHeader: string): UnitCode | null {
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === UNIT_COOKIE) {
      const value = decodeURIComponent(rest.join("="));
      return isUnitCode(value) ? value : null;
    }
  }
  return null;
}

/**
 * Birim bağlantısı. Süzülen sayfada (Vitrin, Kategoriler, Top) aynı sayfada kalır: sayfa numarası
 * ve kategori atılır (kategori başka birime ait olabilir), diğer seçimler korunur. Başka sayfadan
 * vitrine gider. Tümü `?birim=tumu` üretir; proxy çerezi siler ve parametreyi atar.
 */
export function unitHref(
  pathname: string,
  params: URLSearchParams | null,
  unit: UnitCode | null,
): string {
  const onUnitPage = (UNIT_PAGES as readonly string[]).includes(pathname);
  const next = new URLSearchParams(onUnitPage && params ? params : undefined);
  next.delete("page");
  next.delete("category");
  next.set(UNIT_PARAM, unit ?? UNIT_ALL);
  return `${onUnitPage ? pathname : "/"}?${next}`;
}

export type UnitGroup<T> = { unit: UnitCode | null; label: string | null; items: T[] };

/**
 * Kategorileri birim sırasıyla gruplar; grup içinde gelen sıra korunur. Birimi bilinmeyen
 * kategoriler (ör. migration uygulanmadan önce) en sonda başlıksız bir grupta durur. Boş grup yok.
 */
export function groupByUnit<T extends { unit: string | null }>(
  items: readonly T[],
): UnitGroup<T>[] {
  const groups: UnitGroup<T>[] = UNITS.map(({ code, label }) => ({
    unit: code,
    label,
    items: items.filter((item) => item.unit === code),
  }));
  const rest = items.filter((item) => !isUnitCode(item.unit));
  if (rest.length > 0) groups.push({ unit: null, label: null, items: rest });
  return groups.filter((group) => group.items.length > 0);
}

/**
 * Ürünün zorunlu alanlarını belirleyen birim (T-157). Birimi olmayan ya da bilinmeyen kategori
 * (ör. migration öncesi `null`) ve seçilmemiş kategori Yazılım sayılır: kurallar eskisi gibi kalır.
 * DB (`submit_product`, divizyon-veri T-157) aynı varsayımı kullanır.
 */
export function effectiveUnit(unit: string | null | undefined): UnitCode {
  return isUnitCode(unit) ? unit : "yazilim";
}

/** Platform yalnız Yazılım biriminde gösterilir ve zorunludur (T-157). */
export function requiresPlatform(unit: string | null | undefined): boolean {
  return effectiveUnit(unit) === "yazilim";
}

/**
 * Yeni Medya ve Animasyon'da geçerli tanıtım videosu, zorunlu demo/mağaza bağlantısının yerine
 * geçer (T-157). Yazılım'da geçmez; DB de reddeder.
 */
export function acceptsVideoAsLink(unit: string | null | undefined): boolean {
  return effectiveUnit(unit) !== "yazilim";
}

/** Kategori kodundan birim; kategori listede yoksa `null` (Yazılım sayılır). */
export function categoryUnit(
  categories: readonly { value: string; unit?: string | null }[],
  category: string | null | undefined,
): string | null {
  if (!category) return null;
  return categories.find((c) => c.value === category)?.unit ?? null;
}
