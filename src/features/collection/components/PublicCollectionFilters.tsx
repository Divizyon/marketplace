"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type SubmitEvent } from "react";
import badge from "@/shared/ui/badge.module.css";
import { Button, buttonClass } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import { FilterIcon } from "@/shared/ui/icons";
import layout from "@/shared/ui/layout.module.css";
import { PUBLIC_COLLECTION_PATH } from "../paths";
import {
  COLLECTION_FILTER_LABELS,
  COLLECTION_QUERY_MAX,
  EMPTY_COLLECTION_QUERY,
  collection_href,
  parse_collection_query,
} from "../public-filters";
import {
  COLLECTION_FILTER_KEYS,
  type CollectionFilterOptions,
  type CollectionQuery,
} from "../public-types";
import styles from "./PublicCollectionFilters.module.css";

type Props = { slug: string; options: CollectionFilterOptions; query: CollectionQuery };

/**
 * Koleksiyon içi arama ve filtreler. Filtre seçilince, arama ise Enter ya da "Ara" ile uygulanır;
 * her seçim adrese yazılır, geri tuşu önceki sonuca döner. Betik kapalıyken form aynı adrese GET
 * isteği gönderir. Adres başka yoldan değişince (etiket kaldırma, geri tuşu) alanlar adrese uyar.
 */
export function PublicCollectionFilters({ slug, options, query }: Props) {
  const router = useRouter();
  const [pending, start_transition] = useTransition();
  const address = collection_href(slug, { ...query, page: 1 });
  const [seen, set_seen] = useState(address);
  const [draft, set_draft] = useState(query);
  if (seen !== address) {
    set_seen(address);
    set_draft(query);
  }

  function navigate(target: HTMLFormElement) {
    const data = new FormData(target);
    const raw = Object.fromEntries(
      ["q", ...COLLECTION_FILTER_KEYS].map((key) => [key, data.getAll(key).map(String)]),
    );
    const next = parse_collection_query(raw, options);
    set_draft(next);
    start_transition(() => router.push(collection_href(slug, next), { scroll: false }));
  }

  const active = COLLECTION_FILTER_KEYS.flatMap((key) =>
    query[key].map((value) => ({
      key,
      value,
      label: options[key].find((option) => option.value === value)?.label ?? value,
    })),
  );

  return (
    <div className={layout.stack}>
      <form
        action={PUBLIC_COLLECTION_PATH(slug)}
        method="get"
        role="search"
        aria-label="Koleksiyondaki ürünleri ara ve filtrele"
        aria-busy={pending}
        onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
          event.preventDefault();
          navigate(event.currentTarget);
        }}
        className={styles.form}
      >
        <div className={`${form.field} ${styles.search}`}>
          <label htmlFor="collection-search" className="visually_hidden">
            Bu koleksiyonda ara
          </label>
          <input
            id="collection-search"
            type="search"
            name="q"
            placeholder="Bu koleksiyonda ara"
            maxLength={COLLECTION_QUERY_MAX}
            value={draft.q}
            onChange={(event) => set_draft({ ...draft, q: event.currentTarget.value })}
          />
          <Button type="submit" variant="secondary">
            Ara
          </Button>
        </div>
        <details className={styles.filters}>
          <summary className={buttonClass({ variant: "secondary", className: styles.summary })}>
            <FilterIcon />
            Filtreler
            {active.length > 0 ? (
              <span className={badge.count}>
                <span className="visually_hidden">, etkin filtre: </span>
                {active.length}
              </span>
            ) : null}
          </summary>
          <div className={styles.bar}>
            {COLLECTION_FILTER_KEYS.map((key) =>
              options[key].length === 0 ? null : (
                <fieldset key={key} className={`${form.field} ${styles.group}`}>
                  <legend>{COLLECTION_FILTER_LABELS[key]}</legend>
                  <div className={styles.options}>
                    {options[key].map(({ value, label }) => (
                      <label key={value} className={styles.chip}>
                        <input
                          type="checkbox"
                          name={key}
                          value={value}
                          checked={draft[key].includes(value)}
                          onChange={(event) => {
                            if (event.currentTarget.form) navigate(event.currentTarget.form);
                          }}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ),
            )}
          </div>
        </details>
        {pending ? (
          <p className={`${layout.muted} ${layout.small}`} role="status">
            Liste güncelleniyor…
          </p>
        ) : null}
      </form>

      {active.length > 0 || query.q ? (
        <nav aria-label="Aktif filtreler">
          <ul className={`${layout.plain_list} ${layout.row}`}>
            {query.q ? (
              <li>
                <Link
                  href={collection_href(slug, { ...query, q: "", page: 1 })}
                  scroll={false}
                  className={`${badge.badge} ${styles.active}`}
                  aria-label={`Arama: ${query.q} aramasını kaldır`}
                >
                  Arama: “{query.q}” ×
                </Link>
              </li>
            ) : null}
            {active.map(({ key, value, label }) => (
              <li key={`${key}:${value}`}>
                <Link
                  href={collection_href(slug, {
                    ...query,
                    [key]: query[key].filter((item) => item !== value),
                    page: 1,
                  })}
                  scroll={false}
                  className={`${badge.badge} ${styles.active}`}
                  aria-label={`${COLLECTION_FILTER_LABELS[key]}: ${label} filtresini kaldır`}
                >
                  {COLLECTION_FILTER_LABELS[key]}: {label} ×
                </Link>
              </li>
            ))}
            {active.length > 0 ? (
              <li>
                <Link
                  href={collection_href(slug, { ...EMPTY_COLLECTION_QUERY, q: query.q })}
                  scroll={false}
                  className={buttonClass({ variant: "text" })}
                >
                  Filtreleri temizle
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
