import {
  FILTER_KEYS,
  FILTER_LABELS,
  withoutAllFilters,
  withoutFilter,
  withoutSearch,
} from "../filters";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import { SafeLink as Link } from "../safe-navigation";
import styles from "./ActiveFilters.module.css";
import type { FilterKey, FilterOptions, ShowcaseQuery } from "../types";

type Props = {
  options: FilterOptions;
  query: ShowcaseQuery;
  /** Başka yerde seçili görünen filtreler etiket olmaz (vitrinde dönem sekmeleri, T-139). */
  hide?: readonly FilterKey[];
};

/**
 * Aktif arama ve filtreler (AC-3.4.1-02): her seçim bir etikettir, tek tek kaldırılır; "Filtreleri
 * Temizle" filtrelerin hepsini kaldırır, arama ve sıralama tercihi kalır. Arama metni de bir etikettir.
 * Bağlantılar tarayıcı geçmişine eklenir (AC-3.4.1-03, AC-3.4.2-03). Saf bileşen: veri çekmez.
 */
export function ActiveFilters({ options, query, hide = [] }: Props) {
  const chips = FILTER_KEYS.filter((key) => !hide.includes(key)).flatMap((key) =>
    query[key].map((code) => ({
      key,
      code,
      label: options[key].find((o) => o.value === code)?.label ?? code,
    })),
  );
  if (chips.length === 0 && !query.q) return null;

  return (
    <nav aria-label="Aktif filtreler">
      <ul className={styles.list}>
        {query.q ? (
          <li>
            <Link
              href={withoutSearch(query)}
              scroll={false}
              className={`${badge.badge} ${styles.chip}`}
              aria-label={`Arama: ${query.q} aramasını kaldır`}
            >
              Arama: “{query.q}” ×
            </Link>
          </li>
        ) : null}
        {chips.map(({ key, code, label }) => (
          <li key={`${key}:${code}`}>
            <Link
              href={withoutFilter(query, key, code)}
              scroll={false}
              className={`${badge.badge} ${styles.chip}`}
              aria-label={`${FILTER_LABELS[key]}: ${label} filtresini kaldır`}
            >
              {FILTER_LABELS[key]}: {label} ×
            </Link>
          </li>
        ))}
        {chips.length > 0 ? (
          <li>
            <Link
              href={withoutAllFilters(query)}
              scroll={false}
              className={buttonClass({ variant: "text" })}
            >
              Filtreleri Temizle
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
