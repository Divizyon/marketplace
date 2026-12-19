"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSelectedUnit } from "@/shared/units/use-selected-unit";
import { ALL_UNITS, UNITS, unitHref, type UnitCode } from "@/shared/units/units";
import styles from "./UnitChips.module.css";

/**
 * Mobil birim seçimi (DESIGN.md · Mobil, T-145): Vitrin, Kategoriler ve Top başında yatay kayan
 * hap satırı; segment kanalında seçili hap kart zemininde. Masaüstünde gizli (kenar çubuğunda).
 * `unit`: sunucunun çerezden okuduğu birim (ilk çizim).
 */
export function UnitChips({ unit: serverUnit }: { unit: UnitCode | null }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const unit = useSelectedUnit(serverUnit);
  const chips = [
    { key: "all", code: null, label: ALL_UNITS.label, Icon: ALL_UNITS.Icon },
    ...UNITS.map(({ code, label, Icon }) => ({ key: code, code, label, Icon })),
  ];
  return (
    <nav aria-label="Birimler" className={styles.chips}>
      {chips.map(({ key, code, label, Icon }) => (
        <Link
          key={key}
          href={unitHref(pathname, params, code)}
          className={styles.chip}
          aria-current={code === unit ? "true" : undefined}
          scroll={false}
        >
          <Icon size={16} strokeWidth={2} aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}
