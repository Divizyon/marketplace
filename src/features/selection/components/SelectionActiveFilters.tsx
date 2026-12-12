import Link from "next/link";
import { formatDate } from "@/shared/format";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import {
  hasActiveSelectionFilters,
  isReversedRange,
  withoutAllSelectionFilters,
  withoutFrom,
  withoutSearch,
  withoutStatus,
  withoutTo,
  type SelectionListQuery,
} from "../list";
import { SELECTION_STATUS_LABELS } from "../types";
import styles from "./SelectionActiveFilters.module.css";

type Props = { query: SelectionListQuery };

type Chip = { key: string; label: string; href: string };

/**
 * Aktif filtreler (T-067 · AC-4.1.4-03), vitrin kalıbıyla: her seçim kaldırılabilir bir etikettir,
 * "Filtreleri temizle" hepsini kaldırır. Bağlantılar tarayıcı geçmişine eklenir. Ters tarih aralığı
 * uygulanmadığı için etiket olarak gösterilmez; formdaki uyarı onu anlatır. Saf bileşen: veri çekmez.
 */
export function SelectionActiveFilters({ query }: Props) {
  if (!hasActiveSelectionFilters(query)) return null;

  const chips: Chip[] = [];
  if (query.q) {
    chips.push({ key: "q", label: `Arama: “${query.q}”`, href: withoutSearch(query) });
  }
  for (const status of query.statuses) {
    chips.push({
      key: `status:${status}`,
      label: `Durum: ${SELECTION_STATUS_LABELS[status]}`,
      href: withoutStatus(query, status),
    });
  }
  if (!isReversedRange(query)) {
    if (query.from) {
      chips.push({
        key: "from",
        label: `Başlangıç: ${formatDate(query.from)}`,
        href: withoutFrom(query),
      });
    }
    if (query.to) {
      chips.push({ key: "to", label: `Bitiş: ${formatDate(query.to)}`, href: withoutTo(query) });
    }
  }

  return (
    <nav aria-label="Aktif filtreler">
      <ul className={styles.list}>
        {chips.map((chip) => (
          <li key={chip.key}>
            <Link
              href={chip.href}
              scroll={false}
              className={`${badge.badge} ${styles.chip}`}
              aria-label={`${chip.label} filtresini kaldır`}
            >
              {chip.label} ×
            </Link>
          </li>
        ))}
        <li>
          <Link
            href={withoutAllSelectionFilters()}
            scroll={false}
            className={buttonClass({ variant: "text" })}
          >
            Filtreleri temizle
          </Link>
        </li>
      </ul>
    </nav>
  );
}
