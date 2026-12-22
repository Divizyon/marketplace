"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import { load_showcase_period_section, type PeriodSections as Sections } from "../grid-actions";
import type { PeriodSection } from "../types";
import { CategoryRows } from "./CategoryRows";
import styles from "./PeriodSections.module.css";

/** Dönemde ilk görünen ürün sayısı; "Daha fazla göster" her basışta bu kadar ekler (4 satır). */
const PAGE_SIZE = 12;

const CONNECTION_ERROR = "Bağlantı kesildi. Dönem yüklenemedi.";

/** Tetikleyici görünmeden bu kadar önce sıradaki dönem istenir: kullanıcı sona varmadan gelir. */
const PRELOAD_MARGIN = "0px 0px 600px 0px";

type Props = {
  /** Sunucunun yüklediği ilk bölüm ve sıradaki dönemin yeri. Değişince liste baştan kurulur. */
  initial: Sections;
  covers: ReadonlyMap<string, string | null>;
  /** Kart ikonları (T-156): logo varsa logo, yoksa kapak. */
  icons: ReadonlyMap<string, string | null>;
  views: ReadonlyMap<string, number> | null;
  categoryLabels: ReadonlyMap<string, string>;
  morph?: boolean;
  /** false: adreste sıralama seçilidir, sunucunun sırası korunur. */
  sortByViews?: boolean;
};

type State = {
  /** Listenin kurulduğu ilk veri: başka bir `initial` gelince (filtre değişti) liste sıfırlanır. */
  source: Sections;
  items: PeriodSection[];
  next_index: number | null;
  /** Dönemde görünen ürün sayısı; "Daha fazla göster"e basılmayan dönemde `PAGE_SIZE`. */
  limits: Record<string, number>;
  covers: Map<string, string | null>;
  icons: Map<string, string | null>;
  views: Map<string, number> | null;
  status: "idle" | "loading" | "error";
  error: string | null;
};

function fresh({ initial, covers, icons, views }: Props): State {
  return {
    source: initial,
    items: initial.items,
    next_index: initial.next_index,
    limits: {},
    covers: new Map(covers),
    icons: new Map(icons),
    views: views ? new Map(views) : null,
    status: "idle",
    error: null,
  };
}

/**
 * Vitrin ana listesinin dönem bölümleri (DESIGN.md · Vitrin; 21 Ara kararı): dönemler alt alta, en
 * yeni dönem üstte. Her bölümde dönem adı başlıktır, altında olgunluk grupları (CategoryRows) durur.
 * İlk bölüm sunucudan gelir; liste sonuna yaklaşınca (IntersectionObserver) sıradaki dönem istenir.
 * Yüklenirken gösterge, hata olursa "Yeniden Dene" çıkar; dönem kalmayınca tetikleyici kalkar.
 * Betik kapalıyken yalnız ilk dönem görünür (kabul edildi).
 */
export function PeriodSections(props: Props) {
  const { initial, categoryLabels, morph = true, sortByViews = true } = props;
  const [state, set_state] = useState<State>(() => fresh(props));
  // Filtre değişince ProductGridContent yeni `initial` verir: liste ilk dönemden yeniden kurulur.
  const current = state.source === initial ? state : fresh(props);
  if (current !== state) set_state(current);

  const trigger = useRef<HTMLDivElement>(null);
  // Aynı dönem için ikinci istek gitmesin (gözlemci art arda tetiklenebilir).
  const in_flight = useRef<{ source: Sections; index: number } | null>(null);

  const load_next = useCallback(async () => {
    const { source, next_index } = current;
    if (next_index === null) return;
    if (in_flight.current?.source === source && in_flight.current.index === next_index) return;
    in_flight.current = { source, index: next_index };
    set_state((prev) =>
      prev.source === source ? { ...prev, status: "loading", error: null } : prev,
    );

    // Yanıt geldiğinde liste başka bir seçimle kurulmuşsa eski yanıt ekrana yazılmaz.
    const apply = (update: (prev: State) => State) =>
      set_state((prev) => (prev.source === source ? update(prev) : prev));

    try {
      if (!navigator.onLine) {
        apply((prev) => ({ ...prev, status: "error", error: CONNECTION_ERROR }));
        return;
      }
      const response = await load_showcase_period_section(window.location.search, next_index);
      if (!response.ok) {
        apply((prev) => ({ ...prev, status: "error", error: response.error }));
        return;
      }
      const { section, covers, icons, views } = response.data;
      apply((prev) => ({
        ...prev,
        items: section ? [...prev.items, section] : prev.items,
        next_index: response.data.next_index,
        covers: new Map([...prev.covers, ...covers]),
        icons: new Map([...prev.icons, ...icons]),
        views: prev.views && views ? new Map([...prev.views, ...views]) : prev.views,
        status: "idle",
        error: null,
      }));
    } catch {
      apply((prev) => ({ ...prev, status: "error", error: CONNECTION_ERROR }));
    } finally {
      if (in_flight.current?.source === source && in_flight.current.index === next_index) {
        in_flight.current = null;
      }
    }
  }, [current]);

  // Tetikleyici görünür alana yaklaşınca sıradaki dönem. Bölüm kısa kalıp tetikleyici hâlâ görünüyorsa
  // yeni gözlemci ilk bildiriminde yine tetiklenir; ekran dolana kadar dönemler gelir.
  useEffect(() => {
    const node = trigger.current;
    if (!node || current.next_index === null || current.status !== "idle") return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void load_next();
      },
      { rootMargin: PRELOAD_MARGIN },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [current.next_index, current.status, load_next]);

  return (
    <div className={styles.sections}>
      {current.items.map((section) => {
        const id = `period-${section.period_id}`;
        const limit = current.limits[section.period_id] ?? PAGE_SIZE;
        const hidden = section.products.length - limit;
        return (
          <section key={section.period_id} aria-labelledby={id} className={styles.section}>
            <h3 id={id} className={styles.title}>
              {section.name}
            </h3>
            <CategoryRows
              products={section.products}
              covers={current.covers}
              icons={current.icons}
              views={current.views}
              categoryLabels={categoryLabels}
              morph={morph}
              idPrefix={`${id}-`}
              headingLevel={4}
              sortByViews={sortByViews}
              limit={limit}
            />
            {hidden > 0 ? (
              <Button
                variant="secondary"
                className={styles.more}
                onClick={() =>
                  set_state((prev) => ({
                    ...prev,
                    limits: { ...prev.limits, [section.period_id]: limit + PAGE_SIZE },
                  }))
                }
              >
                Daha fazla göster ({hidden})
              </Button>
            ) : null}
          </section>
        );
      })}
      {current.next_index !== null ? (
        <div ref={trigger} className={styles.trigger} data-period-trigger="">
          {current.status === "loading" ? (
            <p className={layout.muted} role="status">
              Dönem yükleniyor…
            </p>
          ) : null}
          {current.status === "error" ? (
            <div className={layout.stack}>
              <ErrorMessage message={current.error ?? CONNECTION_ERROR} />
              <div>
                <Button variant="secondary" onClick={() => void load_next()}>
                  Yeniden Dene
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
