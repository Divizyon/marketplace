"use client";

import { useEffect, useRef, useState, type FocusEvent } from "react";
import { COLLECTION_AREA_LABELS } from "../area";
import type { AreaCollectionData } from "../discovery-queries";
import { CollectionStory } from "./CollectionStory";
import theme from "./CollectionTheme.module.css";
import styles from "./HomeCollections.module.css";

/** Kartlar arası bekleme. */
export const AREA_AUTOPLAY_MS = 5000;
/** İlk geçiş vitrin karuselinden yarım tur sonra: iki kart aynı anda kaymaz. */
export const AREA_AUTOPLAY_OFFSET_MS = 2500;

/**
 * Alan koleksiyonları (T-137): vitrin karuselinin sağındaki dikey hikâye kartı, alanı seçilmiş
 * koleksiyonlar arasında (Yazılım, Yeni Medya, Animasyon sırasıyla) 5 saniyede bir yana kayarak
 * döner. Fare üstündeyken ya da klavye odağı içindeyken durur. Dokunmatikte kaydırarak, noktalarla
 * doğrudan geçilir. Amber etiket koleksiyonun alanıdır. Geçiş vitrin karuseliyle aynıdır: yatay
 * kaydırma (scroll-snap) ve yumuşak kayma.
 */
export function AreaCollections({ collections }: { collections: readonly AreaCollectionData[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  /** Noktalarda büyüyen: kaymada en çok görünen kart. */
  const [shown, setShown] = useState(0);
  const current = useRef(0);
  const moving = useRef(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const first_turn = useRef(true);

  const settle = (settled: number) => {
    moving.current = false;
    current.current = settled;
    setIndex(settled);
    setShown(settled);
  };

  const go = (next: number) => {
    const el = track.current;
    if (!el || Math.abs(el.scrollLeft - next * el.clientWidth) < 1) return;
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    first_turn.current = false;
    current.current = next;
    moving.current = true;
    setShown(next);
  };

  const go_ref = useRef(go);
  useEffect(() => {
    go_ref.current = go;
  });

  // Her geçişten (kendiliğinden ya da elle) sonra sayaç baştan başlar. Aralıklı: kart gizliyken
  // (site intro'su `display:none`) `go` kaymadan döner; aralık bir sonraki turda yeniden dener.
  const paused = hovered || focused;
  const count = collections.length;
  useEffect(() => {
    if (paused || count < 2) return;
    const delay = first_turn.current
      ? AREA_AUTOPLAY_MS + AREA_AUTOPLAY_OFFSET_MS
      : AREA_AUTOPLAY_MS;
    const timer = window.setInterval(() => go_ref.current((current.current + 1) % count), delay);
    return () => window.clearInterval(timer);
  }, [paused, count, shown]);

  const on_scroll = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    const position = el.scrollLeft / el.clientWidth;
    const settled = Math.round(position);
    if (!moving.current) setShown(settled);
    // scrollend olmayan tarayıcı (Safari) için: karta oturunca seçili sayılır.
    if (Math.abs(position - settled) < 0.01 && (!moving.current || settled === current.current)) {
      settle(settled);
    }
  };

  const on_scroll_end = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    settle(Math.round(el.scrollLeft / el.clientWidth));
  };

  const on_blur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  };

  return (
    <section
      className={`${styles.story} ${styles.rotator}`}
      aria-roledescription="karusel"
      aria-label="Alanların koleksiyonları"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={on_blur}
    >
      <div
        ref={track}
        className={styles.rotator_track}
        onScroll={on_scroll}
        onScrollEnd={on_scroll_end}
      >
        {collections.map((collection, i) => (
          <article
            key={collection.id}
            className={
              collection.color_theme
                ? `${styles.rotator_slide} ${theme[collection.color_theme]}`
                : styles.rotator_slide
            }
            aria-roledescription="slayt"
            aria-labelledby={`area-collection-${collection.id}`}
            inert={i !== index}
          >
            <CollectionStory
              collection={collection}
              flag={COLLECTION_AREA_LABELS[collection.area]}
              heading_id={`area-collection-${collection.id}`}
            />
          </article>
        ))}
      </div>
      {count > 1 ? (
        <div className={styles.rotator_dots}>
          {collections.map((collection, i) => (
            <button
              key={collection.id}
              type="button"
              className={styles.rotator_dot}
              aria-label={`${COLLECTION_AREA_LABELS[collection.area]} koleksiyonuna git: ${collection.title}`}
              aria-current={i === index ? "true" : undefined}
              data-shown={i === shown || undefined}
              onClick={() => go(i)}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
