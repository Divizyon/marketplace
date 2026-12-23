"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CoverImage } from "@/shared/product-card/CoverImage";
import styles from "./login_background.module.css";

type Product = { id: string; name: string; url: string; category: string; maturity: string };

const columns = [0, 1, 2, 3];
const icon_scales = [0.7, 0.85, 1, 1.15, 1.35];

function icon_scale(id: string) {
  let index = 0;
  for (const char of id) index = (index * 31 + char.charCodeAt(0)) % icon_scales.length;
  return icon_scales[index];
}

export function Login_background({ products }: { products: Product[] }) {
  const wall = useRef<HTMLDivElement>(null);
  const previous = useRef<string | undefined>(undefined);
  const [active, set_active] = useState<string | null>(null);
  const [paused, set_paused] = useState(false);
  const [visible, set_visible] = useState(false);
  const [expired, set_expired] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(
      "(min-width: 681px) and (prefers-reduced-motion: no-preference)",
    );
    function sync() {
      set_visible(media.matches && !document.hidden);
      if (!media.matches) set_active(null);
    }
    sync();
    media.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      media.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const running = visible && !paused;
  useEffect(() => {
    if (!running || expired || active !== null) return;
    // Yalnız seçim anında ölç. Kopya şeritlerde bile tek bir hücre büyür.
    const timer = window.setInterval(() => {
      const panel = wall.current;
      if (!panel) return;
      const bounds = panel.getBoundingClientRect();
      const choices = Array.from(panel.querySelectorAll<HTMLElement>("[data-slot]")).filter(
        (slot) => {
          if (!slot.querySelector('img[data-loaded="true"]')) return false;
          const rect = slot.getBoundingClientRect();
          const center = rect.top + rect.height / 2 - bounds.top;
          const margin = Math.min(bounds.width * 0.42, 200) / 2 + 100;
          return center > margin && center < bounds.height - margin;
        },
      );
      const others = choices.filter((item) => item.dataset.product !== previous.current);
      const pool = others.length ? others : choices;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) {
        window.clearInterval(timer);
        previous.current = pick.dataset.product;
        set_active(pick.dataset.slot!);
      }
    }, 900);
    return () => window.clearInterval(timer);
  }, [running, expired, active]);

  if (!products.length) return null;
  return (
    <>
      <div
        ref={wall}
        className={styles.wall}
        aria-hidden="true"
        data-running={running}
        // İmzalı adreslerin süresi dolunca her yeni kart 400 alır; ilk hatada kart açmayı bırak.
        onErrorCapture={() => {
          set_expired(true);
          set_active(null);
        }}
      >
        {columns.map((column) => (
          <div key={column} className={styles.track} data-front={active?.startsWith(column + "-")}>
            {[0, 1].map((copy) => (
              <div key={copy} className={styles.group}>
                {Array.from({ length: 8 }, (_, row) => {
                  const product =
                    products[
                      (row * columns.length + column + Math.floor(row / 4)) % products.length
                    ];
                  const slot = [column, copy, row].join("-");
                  return (
                    <div
                      key={slot}
                      data-slot={slot}
                      data-product={product.id}
                      style={{ "--icon-scale": icon_scale(product.id) } as React.CSSProperties}
                      className={styles.slot}
                    >
                      <CoverImage
                        key={product.url}
                        src={product.url}
                        className={styles.icon}
                        fallback={null}
                      />
                      {active === slot && (
                        <div
                          className={styles.exit}
                          onAnimationEnd={(event) => {
                            if (event.target === event.currentTarget) set_active(null);
                          }}
                        >
                          <div className={styles.card}>
                            <CoverImage src={product.url} className={styles.art} fallback={null} />
                            <strong>{product.name}</strong>
                            <div className={styles.tags}>
                              <span>{product.category}</span>
                              {product.maturity && <b>{product.maturity}</b>}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
      <button
        type="button"
        className={styles.control}
        onClick={() => set_paused(!paused)}
        aria-label={paused ? "Arka planı oynat" : "Arka planı duraklat"}
      >
        {paused ? <Play aria-hidden="true" size={16} /> : <Pause aria-hidden="true" size={16} />}
      </button>
    </>
  );
}
