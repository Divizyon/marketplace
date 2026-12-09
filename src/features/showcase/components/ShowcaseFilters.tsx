"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type SubmitEvent,
} from "react";
import {
  FILTER_KEYS,
  FILTER_LABELS,
  SEARCH_MAX_LENGTH,
  SEARCH_PARAM,
  SORT_LABELS,
  SORT_PARAM,
  parseShowcaseQuery,
  showcaseHref,
} from "../filters";
import type { FilterOptions, ShowcaseQuery, SortKey } from "../types";

type Props = { options: FilterOptions; query: ShowcaseQuery };

/** Yazma durduktan sonra aramanın çalışmasına kadar geçen süre (ms). */
const SEARCH_DELAY_MS = 300;

/**
 * Arama, filtre ve sıralama formu (AC-3.4.1-01, -03; AC-3.4.2-01, -03). Seçim değişince liste anında
 * güncellenir: adres `router.push` ile değişir, her değişiklik tarayıcı geçmişine eklenir, geri tuşu
 * önceki sonuca döner. Arama yazarken her tuş geçmişe eklenmesin diye yazma durunca (SEARCH_DELAY_MS)
 * ya da Enter'da çalışır.
 *
 * Vitrin JavaScript gerektirir: `cacheComponents` açıkken adresi okuyan liste ve bu form <Suspense>
 * içinde akışla gelir (docs/kararlar.md · B-06). React akışlı içeriği önce gizli bir kapta gönderir,
 * görünür yapan betiktir; JavaScript kapalıyken form da liste de görünmez. Bu yüzden JavaScript'siz
 * "Uygula" düğmesi yoktur.
 *
 * Kutular denetimsizdir (defaultChecked). Adres başka yoldan değişince (etiketten kaldırma, geri tuşu)
 * ProductGrid formu `key` ile yeniden kurar; anahtar arama metnini içermez ki yazarken odak kaybolmasın.
 * Arama kutusu bu yüzden denetimlidir: adresteki `q`, kendi gönderdiğimiz metinden farklıysa (geri
 * tuşu, arama etiketinin kaldırılması) kutuya yazılır.
 */
export function ShowcaseFilters({ options, query }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(query.q);
  const [seenQ, setSeenQ] = useState(query.q);
  const [sentQ, setSentQ] = useState(query.q);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  if (query.q !== seenQ) {
    setSeenQ(query.q);
    if (query.q !== sentQ) setSearch(query.q);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  function navigate(form: HTMLFormElement) {
    clearTimeout(timer.current);
    const data = new FormData(form);
    const raw = Object.fromEntries(
      [...FILTER_KEYS, SORT_PARAM, SEARCH_PARAM].map((key) => [key, data.getAll(key).map(String)]),
    );
    const next = parseShowcaseQuery(raw, options);
    setSentQ(next.q);
    startTransition(() => router.push(showcaseHref(next), { scroll: false }));
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(event.currentTarget);
  }

  function onChange(event: ChangeEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    // React'ın tipi hedefi formun kendisi sayar; değişiklik ise içindeki alandan gelir.
    const target: EventTarget = event.target;
    if (!(target instanceof HTMLInputElement) || target.name !== SEARCH_PARAM) {
      navigate(form);
      return;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => navigate(form), SEARCH_DELAY_MS);
  }

  return (
    <form
      action="/"
      method="get"
      role="search"
      aria-label="Ürünleri ara, filtrele ve sırala"
      aria-busy={pending}
      onSubmit={onSubmit}
      onChange={onChange}
      className="stack"
    >
      <div className="field">
        <label htmlFor="showcase-search">Ara</label>
        <input
          id="showcase-search"
          type="search"
          name={SEARCH_PARAM}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="Ürün adı, özet, açıklama veya teknoloji"
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>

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
