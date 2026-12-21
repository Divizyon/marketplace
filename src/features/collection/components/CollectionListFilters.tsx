import Link from "next/link";
import { Button, buttonClass } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import { SearchField } from "@/shared/ui/ListSearch";
import {
  COLLECTION_STATUSES,
  has_list_filter,
  KIND_PARAM,
  list_href,
  STATUS_PARAM,
  type CollectionListFilter,
} from "../list";
import { COLLECTIONS_PATH } from "../paths";
import { COLLECTION_KIND_LABELS, COLLECTION_KINDS, COLLECTION_STATUS_LABELS } from "../types";
import styles from "./CollectionListFilters.module.css";

/**
 * Durum ve tür filtresi (AC-8.1.4-04). Seçki listesi gibi GET formudur: seçim sayfa adresine
 * yazılır, betik kapalıyken de çalışır.
 */
export function CollectionListFilters({ filter }: { filter: CollectionListFilter }) {
  return (
    <form
      // Adres değişince (temizleme, geri tuşu) form yeni değerlerle yeniden kurulur.
      key={list_href(filter)}
      method="GET"
      action={COLLECTIONS_PATH}
      role="search"
      aria-label="Koleksiyon filtreleri"
      className={styles.filters}
    >
      <SearchField id="collection-filter-q" label="Başlıkta ara" value={filter.q ?? ""} />
      <CheckGroup
        legend="Durum"
        name={STATUS_PARAM}
        codes={COLLECTION_STATUSES}
        labels={COLLECTION_STATUS_LABELS}
        selected={filter.statuses}
      />
      <CheckGroup
        legend="Tür"
        name={KIND_PARAM}
        codes={COLLECTION_KINDS}
        labels={COLLECTION_KIND_LABELS}
        selected={filter.kinds}
      />
      <div className={form.actions}>
        <Button type="submit" variant="secondary">
          Filtrele
        </Button>
        {has_list_filter(filter) ? (
          <Link href={COLLECTIONS_PATH} className={buttonClass({ variant: "text" })}>
            Filtreleri temizle
          </Link>
        ) : null}
      </div>
    </form>
  );
}

function CheckGroup<Code extends string>({
  legend,
  name,
  codes,
  labels,
  selected,
}: {
  legend: string;
  name: string;
  codes: readonly Code[];
  labels: Record<Code, string>;
  selected: readonly Code[];
}) {
  return (
    <fieldset className={form.field}>
      <legend>{legend}</legend>
      <div className={form.options}>
        {codes.map((code) => (
          <label key={code} className={form.check}>
            <input
              type="checkbox"
              name={name}
              value={code}
              defaultChecked={selected.includes(code)}
            />
            {labels[code]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
