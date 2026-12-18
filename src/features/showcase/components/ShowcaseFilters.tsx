"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type SubmitEvent,
} from "react";
import { ArrowDownUp, SlidersHorizontal } from "lucide-react";
import { buttonClass } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import segmented from "@/shared/ui/segmented.module.css";
import {
  DEFAULT_SORT,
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

type Props = {
  options: FilterOptions;
  query: ShowcaseQuery;
  /**
   * Vitrin "Tüm ürünler" (DESIGN.md · Vitrin, T-139): filtre paneli, kategori hapları ve sıralama
   * yok; dönemler "Tümü"yle birlikte sekme olarak görünür. Adresteki diğer seçimler ve sıralama gizli
   * alanla korunur, kaybolmaz. Form yine de çizilir: üst menüdeki canlı arama bu forma bağlıdır.
   */
  periodOnly?: boolean;
};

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
export function ShowcaseFilters({ options, query, periodOnly = false }: Props) {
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

  // Kategoriler çubukta hep görünür; düğmedeki sayı panelin içindeki seçimleri sayar.
  const activeCount = FILTER_KEYS.reduce(
    (sum, key) => (key === "category" ? sum : sum + query[key].length),
    0,
  );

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
      {periodOnly ? (
        <>
          {FILTER_KEYS.flatMap((key) =>
            key === "period"
              ? []
              : query[key].map((value) => (
                  <input key={`${key}:${value}`} type="hidden" name={key} value={value} />
                )),
          )}
          {query.sort !== DEFAULT_SORT ? (
            <input type="hidden" name={SORT_PARAM} value={query.sort} />
          ) : null}
        </>
      ) : null}

      <div className={styles.toolbar}>
        {!periodOnly && options.category.length > 0 ? (
          <fieldset className={styles.categories}>
            <legend className="visually_hidden">{FILTER_LABELS.category}</legend>
            <div className={styles.chip_row}>
              {options.category.map((option) => (
                <label key={option.value} className={styles.chip}>
                  <input
                    type="checkbox"
                    name="category"
                    value={option.value}
                    defaultChecked={query.category.includes(option.value)}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {periodOnly ? <PeriodTabs options={options.period} selected={query.period} /> : null}

        {periodOnly ? null : (
          <div className={styles.controls}>
            <details className={styles.filters}>
              <summary className={styles.summary}>
                <SlidersHorizontal size={16} aria-hidden />
                Filtreler
                {activeCount > 0 ? (
                  <span className={styles.badge}>
                    <span className="visually_hidden">, etkin filtre: </span>
                    {activeCount}
                  </span>
                ) : null}
              </summary>
              <div className={styles.panel}>
                {FILTER_KEYS.map((key) =>
                  key === "category" || options[key].length === 0 ? null : (
                    <fieldset key={key} className={styles.group}>
                      <legend className={styles.legend}>{FILTER_LABELS[key]}</legend>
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

            <label className={styles.sort}>
              <span className="visually_hidden">Sırala</span>
              <ArrowDownUp size={16} aria-hidden className={styles.sort_icon} />
              <select id="showcase-sort" name={SORT_PARAM} defaultValue={query.sort}>
                {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                  <option key={key} value={key}>
                    {SORT_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      {pending ? (
        <p className={styles.status} role="status">
          Liste güncelleniyor…
        </p>
      ) : null}
    </form>
  );
}

/**
 * Dönem sekmeleri (T-139): "Tümü" ve Yayında ürünü olan dönemler, en yeni solda (`options.period`
 * sırası). Segment kontrolü görünümünde tek seçimli radyo grubu; seçim formun `onChange`'iyle anında
 * uygulanır, betik kapalıyken "Uygula" ile gönderilir. Adreste birden çok dönem varsa (eski bağlantı)
 * hiçbir dönem seçili görünmez; bir sekmeye basınca tek döneme iner. Dönem yoksa sekmeler çizilmez.
 */
function PeriodTabs({
  options,
  selected,
}: {
  options: FilterOptions["period"];
  selected: readonly string[];
}) {
  if (options.length === 0) return null;
  const current = selected.length === 1 ? selected[0] : selected.length === 0 ? "" : null;
  const tabs = [{ value: "", label: "Tümü" }, ...options];
  return (
    <fieldset className={styles.periods}>
      <legend className="visually_hidden">{FILTER_LABELS.period}</legend>
      <div className={`${segmented.segmented} ${styles.period_track}`}>
        {tabs.map((tab) => (
          <label key={tab.value || "all"} className={`${segmented.option} ${styles.period_tab}`}>
            <input
              type="radio"
              name="period"
              value={tab.value}
              defaultChecked={current === tab.value}
            />
            {tab.label}
          </label>
        ))}
      </div>
      <noscript>
        <button type="submit" className={buttonClass({ variant: "secondary" })}>
          Uygula
        </button>
      </noscript>
    </fieldset>
  );
}
