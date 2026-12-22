"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import { load_showcase_period_section, type PeriodSections as Sections } from "../grid-actions";
import type { FilterOption, PeriodSection } from "../types";
import { CategoryRows } from "./CategoryRows";
import { PeriodRail } from "./PeriodRail";
import styles from "./PeriodSections.module.css";

const CONNECTION_ERROR = "Bağlantı kesildi. Dönem yüklenemedi.";

/** Tetikleyici görünmeden bu kadar önce sıradaki dönem istenir: kullanıcı sona varmadan gelir. */
const PRELOAD_MARGIN = "0px 0px 600px 0px";

/** Okuma çizgisi: üst kenarı ekranın bu oranını geçen son bölüm "okunan dönem"dir. */
const READING_LINE = 0.4;
/**
 * Dar ekranda ad sabit başlıktadır: dönem, başlığı üst çubuğun altındaki yerine gelince değişir ki
 * nokta ile ad hep aynı dönemi göstersin (PeriodSections.module.css · .title, aynı eşik).
 */
const PINNED_TITLE = "(max-width: 1715px)";
const PINNED_LINE = 112;
/** Bölümler arası boşluk (--space-10). */
const SECTION_GAP = 40;

const section_id = (period_id: string) => `period-section-${period_id}`;

function glide(node: HTMLElement | null, block: ScrollLogicalPosition) {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  node?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block });
}

type Props = {
  /** Sunucunun yüklediği ilk bölüm ve sıradaki dönemin yeri. Değişince liste baştan kurulur. */
  initial: Sections;
  /** Bütün dönemler, en yeni önce; `next_index` bu listedeki yerdir. */
  periods: readonly FilterOption[];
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
 * Soldaki dönem göstergesi (PeriodRail) okunan dönemi izler; tıklanan dönem yüklü değilse aradakiler
 * sırayla yüklenir, sonra oraya kayılır.
 * Betik kapalıyken yalnız ilk dönem görünür (kabul edildi).
 */
export function PeriodSections(props: Props) {
  const { initial, periods, categoryLabels, morph = true, sortByViews = true } = props;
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

  const [active, set_active] = useState<string | null>(null);
  // Tıklanan dönem: `pending` iken yüklenmesi beklenir, sonra kullanıcı kaydırana kadar etkin kalır
  // (yumuşak kayma sırasında ve sayfa sonuna sığan kısa dönemlerde nokta başka döneme atlamaz).
  const jump = useRef<{
    source: Sections;
    period_id: string;
    pending: boolean;
    /** Kayılırken yüklü bölüm sayısı: sonradan bölüm gelirse kayış tamamlanır. */
    loaded: number;
  } | null>(null);

  const rail = useRef<HTMLUListElement>(null);

  const measure = useCallback(() => {
    const { items, next_index } = current;
    const pinned = window.matchMedia?.(PINNED_TITLE).matches ?? false;
    const line = pinned ? PINNED_LINE : window.innerHeight * READING_LINE;
    const rect = (index: number) =>
      items[index] &&
      document.getElementById(section_id(items[index].period_id))?.getBoundingClientRect();

    const locked = jump.current?.source === current.source ? jump.current : null;
    let index: number;
    if (locked) {
      index = items.findIndex((item) => item.period_id === locked.period_id);
    } else {
      const at_end =
        !pinned &&
        next_index === null &&
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      index = at_end
        ? items.length - 1
        : Math.max(
            items.findLastIndex((_, i) => (rect(i)?.top ?? Infinity) <= line),
            0,
          );
      set_active(items[index]?.period_id ?? null);
    }

    // Çizginin doluluğu: dönem okuma çizgisine gelince 0, sıradaki dönem gelince 1.
    const box = rect(index);
    if (!box) return;
    const next_top = rect(index + 1)?.top ?? box.bottom + SECTION_GAP;
    const progress = Math.min(Math.max((line - box.top) / Math.max(next_top - box.top, 1), 0), 1);
    rail.current?.style.setProperty("--at", (index + progress).toFixed(3));
  }, [current]);

  // Okunan dönem: kaydırma, boyut ve yeni bölümle yeniden ölçülür, kare başına en çok bir kez.
  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    // Kullanıcının kendi hareketi bekleyen atlamayı bırakır.
    const release = () => {
      jump.current = null;
      schedule();
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", release);
    window.addEventListener("mousedown", release);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", release);
      window.removeEventListener("mousedown", release);
    };
  }, [measure]);

  /** Bekleyen atlamayı ilerletir: hedef yüklendiyse kayar, değilse sıradaki dönemi ister. */
  const advance = useCallback(() => {
    const target = jump.current;
    if (!target?.pending || target.source !== current.source || current.status === "loading")
      return;
    const place = (period_id: string) => periods.findIndex((p) => p.value === period_id);
    const index = place(target.period_id);
    const { items, next_index } = current;
    if (next_index !== null && next_index <= index) {
      void load_next();
      return;
    }
    // Hedef boş çıktıysa ondan sonraki ilk bölüme, o da yoksa sonuncuya gidilir.
    const found = items.find((item) => place(item.period_id) >= index) ?? items.at(-1);
    if (!found) return;
    jump.current = {
      ...target,
      period_id: found.period_id,
      pending: false,
      loaded: items.length,
    };
    set_active(found.period_id);
    glide(document.getElementById(section_id(found.period_id)), "start");
  }, [current, load_next, periods]);

  // Bölüm geldikçe atlama sürer; hata atlamayı bitirir, "Yeniden Dene" listede kalır.
  useEffect(() => {
    const target = jump.current;
    if (!target || target.source !== current.source) return;
    if (!target.pending) {
      // Kısa bölümün altı henüz boşken sayfa yetmemiş olabilir; altına bölüm gelince yerine oturur.
      if (current.items.length <= target.loaded) return;
      target.loaded = current.items.length;
      glide(document.getElementById(section_id(target.period_id)), "start");
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (current.status === "error") {
        jump.current = null;
        measure();
      } else {
        advance();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [advance, current, measure]);

  const select = (period_id: string) => {
    jump.current = { source: current.source, period_id, pending: true, loaded: 0 };
    set_active(period_id);
    advance();
    // Dönem henüz yüklü değil: tıklama karşılıksız kalmasın, "Dönem yükleniyor…" görünür.
    if (jump.current.pending) glide(trigger.current, "center");
  };

  // Ürünü olmadığı anlaşılan (atlanmış) dönem göstergeden düşer.
  const loaded = new Set(current.items.map((item) => item.period_id));
  const rail_periods = periods.filter(
    (period, index) =>
      loaded.has(period.value) || (current.next_index !== null && index >= current.next_index),
  );

  return (
    <div className={styles.sections}>
      <PeriodRail periods={rail_periods} active={active} on_select={select} list_ref={rail} />
      {current.items.map((section) => {
        const id = `period-${section.period_id}`;
        return (
          <section
            key={section.period_id}
            id={section_id(section.period_id)}
            aria-labelledby={id}
            className={styles.section}
          >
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
              paged
            />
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
