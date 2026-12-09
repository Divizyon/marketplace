"use client";

import { useRouter } from "next/navigation";
import { useTransition, type SubmitEvent } from "react";
import {
  FILTER_KEYS,
  FILTER_LABELS,
  SORT_LABELS,
  SORT_PARAM,
  parseShowcaseQuery,
  showcaseHref,
} from "../filters";
import type { FilterOptions, ShowcaseQuery, SortKey } from "../types";

type Props = { options: FilterOptions; query: ShowcaseQuery };

/**
 * Filtre ve sıralama formu (AC-3.4.1-01, -03). Seçim değişince liste anında güncellenir: adres
 * `router.push` ile değişir, her değişiklik tarayıcı geçmişine eklenir, geri tuşu önceki sonuca döner.
 *
 * Vitrin JavaScript gerektirir: `cacheComponents` açıkken adresi okuyan liste ve bu form <Suspense>
 * içinde akışla gelir (docs/kararlar.md · B-06). React akışlı içeriği önce gizli bir kapta gönderir,
 * görünür yapan betiktir; JavaScript kapalıyken form da liste de görünmez. Bu yüzden JavaScript'siz
 * "Uygula" düğmesi yoktur.
 *
 * Kutular denetimsizdir (defaultChecked). Adres başka yoldan değişince (etiketten kaldırma, geri tuşu)
 * ProductGrid formu `key` ile yeniden kurar.
 */
export function ShowcaseFilters({ options, query }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function navigate(form: HTMLFormElement) {
    const data = new FormData(form);
    const raw = Object.fromEntries(
      [...FILTER_KEYS, SORT_PARAM].map((key) => [key, data.getAll(key).map(String)]),
    );
    const href = showcaseHref(parseShowcaseQuery(raw, options));
    startTransition(() => router.push(href, { scroll: false }));
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(event.currentTarget);
  }

  return (
    <form
      action="/"
      method="get"
      aria-label="Ürünleri filtrele ve sırala"
      aria-busy={pending}
      onSubmit={onSubmit}
      onChange={(event) => navigate(event.currentTarget)}
      className="stack"
    >
      <div className="field">
        <label htmlFor="showcase-sort">Sırala</label>
        <select id="showcase-sort" name={SORT_PARAM} defaultValue={query.sort}>
          {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
            <option key={key} value={key}>
              {SORT_LABELS[key]}
            </option>
          ))}
        </select>
      </div>

      {FILTER_KEYS.map((key) =>
        options[key].length === 0 ? null : (
          <fieldset key={key} className="field">
            <legend>{FILTER_LABELS[key]}</legend>
            {options[key].map((option) => (
              <label key={option.value} style={{ display: "flex", gap: "0.5rem" }}>
                <input
                  type="checkbox"
                  name={key}
                  value={option.value}
                  defaultChecked={query[key].includes(option.value)}
                />
                {option.label}
              </label>
            ))}
          </fieldset>
        ),
      )}

      {pending ? (
        <p className="muted" role="status">
          Liste güncelleniyor…
        </p>
      ) : null}
    </form>
  );
}
