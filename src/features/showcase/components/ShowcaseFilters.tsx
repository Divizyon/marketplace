"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type SubmitEvent,
} from "react";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import { FilterIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import layout from "@/shared/ui/layout.module.css";
import {
  FILTER_HINTS,
  FILTER_KEYS,
  FILTER_LABELS,
  SEARCH_PARAM,
  SORT_LABELS,
  SORT_PARAM,
  parseShowcaseQuery,
  showcaseHref,
} from "../filters";
import { useSafeNavigate } from "../safe-navigation";
import { SEARCH_INPUT_EVENT, sendSearchSync, type SearchInputDetail } from "../search-bridge";
import type { FilterOptions, ShowcaseQuery, SortKey } from "../types";
import styles from "./ShowcaseFilters.module.css";

type Props = { options: FilterOptions; query: ShowcaseQuery };

/** Yazma durduktan sonra aramanın çalışmasına kadar geçen süre (ms). */
const SEARCH_DELAY_MS = 300;

/**
 * Arama, filtre ve sıralama formu (AC-3.4.1-01, -03; AC-3.4.2-01, -03). Seçim değişince liste anında
 * güncellenir: başarılı seçim tarayıcı geçmişine eklenir, geri tuşu
 * önceki sonuca döner. Arama yazarken her tuş geçmişe eklenmesin diye yazma durunca (SEARCH_DELAY_MS)
 * ya da Enter'da çalışır.
 *
 * Arama kutusu üst menüdedir (`SiteSearch`, DESIGN.md · Arama); yazılan metin `search-bridge`
 * olaylarıyla bu forma gelir ve gizli `q` alanıyla filtrelerle birlikte gönderilir. Filtreler
 * "Filtreler" düğmesiyle açılan çubuktadır (DESIGN.md · Filtre); `<details>` olduğu için betik
 * kapalıyken de açılır.
 *
 * JavaScript kapalıysa form filtreleri ve adresteki aramayı yerel GET isteğiyle gönderir.
 *
 * Kutular denetimsizdir (defaultChecked). Adres başka yoldan değişince (etiketten kaldırma, geri tuşu)
 * ProductGrid formu `key` ile yeniden kurar; anahtar arama metnini içermez ki yazarken odak kaybolmasın.
 * Arama metni bu yüzden denetimlidir: adresteki `q`, kendi gönderdiğimiz metinden farklıysa (geri
 * tuşu, arama etiketinin kaldırılması) üst menüdeki kutuya yazılır.
 */
export function ShowcaseFilters({ options, query }: Props) {
  const go = useSafeNavigate();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(query.q);
  const [seenQ, setSeenQ] = useState(query.q);
  const [sentQ, setSentQ] = useState(query.q);
  // Kutuya yazılacak metin; her değişiklikte yeni nesne, aynı metin de yeniden bildirilir.
  const [sync, setSync] = useState({ q: query.q });
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  if (query.q !== seenQ) {
    setSeenQ(query.q);
    if (query.q !== sentQ) {
      setSearch(query.q);
      setSync({ q: query.q });
    }
  }

  useEffect(() => sendSearchSync(sync), [sync]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function navigate(target: HTMLFormElement, q?: string) {
    clearTimeout(timer.current);
    const data = new FormData(target);
    const raw = Object.fromEntries(
      [...FILTER_KEYS, SORT_PARAM, SEARCH_PARAM].map((key) => [key, data.getAll(key).map(String)]),
    );
    if (q !== undefined) raw[SEARCH_PARAM] = [q];
    const next = parseShowcaseQuery(raw, options);
    setSentQ(next.q);
    startTransition(() => go?.(showcaseHref(next), { scroll: false }));
  }

  // Üst menüdeki kutudan gelen arama. Olay üstlenilir ki kutu kendi başına göndermesin.
  // Dinleyici bir kez kurulur; her çizimden sonra güncel `navigate`'i gören işleyici ref'e yazılır.
  const onSearchInput = useRef<(detail: SearchInputDetail) => void>(() => {});
  useEffect(() => {
    onSearchInput.current = ({ q, submit }) => {
      const target = formRef.current;
      if (!target) return;
      setSearch(q);
      clearTimeout(timer.current);
      if (submit) navigate(target, q);
      else timer.current = setTimeout(() => navigate(target, q), SEARCH_DELAY_MS);
    };
  });
  useEffect(() => {
    function listener(event: Event) {
      event.preventDefault();
      onSearchInput.current((event as CustomEvent<SearchInputDetail>).detail);
    }
    window.addEventListener(SEARCH_INPUT_EVENT, listener);
    return () => window.removeEventListener(SEARCH_INPUT_EVENT, listener);
  }, []);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(event.currentTarget);
  }

  function onChange(event: ChangeEvent<HTMLFormElement>) {
    navigate(event.currentTarget);
  }

  const activeCount = FILTER_KEYS.reduce((sum, key) => sum + query[key].length, 0);

  return (
    <form
      ref={formRef}
      action="/"
      method="get"
      aria-label="Ürünleri filtrele ve sırala"
      aria-busy={pending}
      onSubmit={onSubmit}
      onChange={onChange}
      className={styles.form}
    >
      <input type="hidden" name={SEARCH_PARAM} value={search} />

      <details className={styles.filters}>
        <summary className={buttonClass({ variant: "secondary", className: styles.summary })}>
          <FilterIcon />
          Filtreler
          {activeCount > 0 ? (
            <span className={badge.count}>
              <span className="visually_hidden">, etkin filtre: </span>
              {activeCount}
            </span>
          ) : null}
        </summary>
        <div className={styles.bar}>
          {FILTER_KEYS.map((key) =>
            options[key].length === 0 ? null : (
              <fieldset key={key} className={`${form.field} ${styles.group}`}>
                <legend>{FILTER_LABELS[key]}</legend>
                {FILTER_HINTS[key] ? <p className={form.help}>{FILTER_HINTS[key]}</p> : null}
                <div className={styles.options}>
                  {options[key].map((option) => (
                    <label key={option.value} className={styles.chip}>
                      <input
                        type="checkbox"
                        name={key}
                        value={option.value}
                        defaultChecked={query[key].includes(option.value)}
                      />
                      {option.label}
                      {option.count !== undefined ? (
                        <span className={styles.count}>
                          <span className="visually_hidden">, ürün sayısı: </span>
                          {option.count}
                        </span>
                      ) : null}
                    </label>
                  ))}
                </div>
              </fieldset>
            ),
          )}
          <noscript>
            <button type="submit" className={buttonClass({ variant: "primary" })}>
              Uygula
            </button>
          </noscript>
        </div>
      </details>

      <div className={`${form.field} ${styles.sort}`}>
        <label htmlFor="showcase-sort" className={layout.small}>
          Sırala
        </label>
        <select id="showcase-sort" name={SORT_PARAM} defaultValue={query.sort}>
          {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
            <option key={key} value={key}>
              {SORT_LABELS[key]}
            </option>
          ))}
        </select>
      </div>

      {pending ? (
        <p className={`${layout.muted} ${layout.small} ${styles.status}`} role="status">
          Liste güncelleniyor…
        </p>
      ) : null}
    </form>
  );
}
