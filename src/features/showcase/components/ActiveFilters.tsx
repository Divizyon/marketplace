import Link from "next/link";
import { FILTER_KEYS, FILTER_LABELS, withoutAllFilters, withoutFilter } from "../filters";
import type { FilterOptions, ShowcaseQuery } from "../types";

type Props = { options: FilterOptions; query: ShowcaseQuery };

/**
 * Aktif filtreler (AC-3.4.1-02): her seçim bir etikettir, tek tek kaldırılır; "Filtreleri Temizle"
 * hepsini kaldırır, sıralama tercihi kalır. Bağlantılar tarayıcı geçmişine eklenir (AC-3.4.1-03).
 * Saf bileşen: veri çekmez.
 */
export function ActiveFilters({ options, query }: Props) {
  const chips = FILTER_KEYS.flatMap((key) =>
    query[key].map((code) => ({
      key,
      code,
      label: options[key].find((o) => o.value === code)?.label ?? code,
    })),
  );
  if (chips.length === 0) return null;

  return (
    <nav aria-label="Aktif filtreler">
      <ul
        style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", padding: 0, listStyle: "none" }}
      >
        {chips.map(({ key, code, label }) => (
          <li key={`${key}:${code}`}>
            <Link
              href={withoutFilter(query, key, code)}
              scroll={false}
              className="badge"
              aria-label={`${FILTER_LABELS[key]}: ${label} filtresini kaldır`}
            >
              {FILTER_LABELS[key]}: {label} ×
            </Link>
          </li>
        ))}
        <li>
          <Link href={withoutAllFilters(query)} scroll={false}>
            Filtreleri Temizle
          </Link>
        </li>
      </ul>
    </nav>
  );
}
