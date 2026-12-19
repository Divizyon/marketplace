"use client";

import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { UNIT_PARAM, readUnitCookie, resolveUnit, type UnitCode } from "./units";

const subscribe = () => () => {};

/**
 * İstemcide seçili birim: adres, yoksa çerez. Çerez her çizimde yeniden okunur (gezinme menüyü
 * yeniden çizer); ilk çizimde sunucunun okuduğu değer kullanılır, hidrasyon uyuşur.
 */
export function useSelectedUnit(serverCookieUnit: UnitCode | null = null): UnitCode | null {
  const params = useSearchParams();
  const cookieUnit = useSyncExternalStore(
    subscribe,
    () => readUnitCookie(document.cookie),
    () => serverCookieUnit,
  );
  return resolveUnit(params.get(UNIT_PARAM), cookieUnit);
}
