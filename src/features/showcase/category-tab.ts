import type { UnitCode } from "@/shared/units/units";

/** Kategoriler sayfasının kendi parametresi: `?birim=` çereze yazıldığı için burada kullanılmaz. */
export const TAB_PARAM = "sekme";

/**
 * Açılış sekmesi: adresteki `sekme`, yoksa seçili birim (çerez), yoksa Yazılım. Geçersiz değer ve
 * kategorisi olmayan birim atlanır; en sonda kategorisi olan ilk birim kalır.
 */
export function openingTab(
  param: string | null,
  unit: UnitCode | null,
  available: readonly UnitCode[],
): UnitCode | undefined {
  return [param, unit, "yazilim", ...available]
    .map((code) => available.find((unitCode) => unitCode === code))
    .find((code) => code !== undefined);
}
