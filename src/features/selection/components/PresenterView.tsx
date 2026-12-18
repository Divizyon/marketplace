"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
import {
  current_slide,
  progress,
  rehearsal_warning,
  step,
  type Slide,
  type StepAction,
} from "../presentation";
import type { PresenterData } from "../queries";
import {
  presentation_channel,
  type PresenterMessage,
  type StageMessage,
  type StageStatus,
} from "../stage-sync";
import type { PresentationState } from "../types";
import { PresentationOfflineCache } from "./PresentationOfflineCache";
import styles from "./PresenterView.module.css";

/** Sahne bu sürede cevap vermezse "Sahne penceresi açık değil" gösterilir. */
export const STAGE_TIMEOUT_MS = 1500;

export const NO_NOTE = "Bu ürün için not yok";
export const OFFLINE = "Çevrimdışı: geçişler bağlantı gelince kaydedilecek";
export const STAGE_CLOSED = "Sahne penceresi açık değil. Komutlar sahne açılınca çalışır.";

/** "12:05" ya da "1:02:05". */
export function format_elapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function slide_name(slide: Slide, deck: PresenterData["deck"]): string {
  if (slide.kind === "opening") return "Açılış";
  if (slide.kind === "closing") return "Kapanış";
  return deck[slide.index].name;
}

/**
 * Sunucu görünümü (US-4.2.4): o anki ürünün adı ve etkinlik notu, sıradaki ürün, ilerleme, geçen süre.
 * Sahne tek yazardır: buradaki ileri/geri/atla komutları BroadcastChannel ile sahneye gider, sahne
 * durumu geri yayınlar (≤ 1 sn). Pencere kapanınca sahne etkilenmez. Çevrimdışı göstergesi ve
 * sunucuya yönelik uyarılar yalnızca burada görünür (AC-4.2.5-01, AC-4.2.5-04/05).
 */
export function PresenterView({ data }: { data: PresenterData }) {
  const { selection, deck } = data;
  const [state, set_state] = useState<PresentationState>(data.presentation.state);
  const [status, set_status] = useState<StageStatus>({
    online: true,
    pending: false,
    started_at: data.presentation.started_at,
    warnings: [],
    unavailable: [],
  });
  const [stage_open, set_stage_open] = useState<boolean | null>(null);
  const [now, set_now] = useState(() => Date.now());
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const timeout = setTimeout(() => set_stage_open((open) => open ?? false), STAGE_TIMEOUT_MS);
    if (typeof BroadcastChannel === "undefined") return () => clearTimeout(timeout);
    const bc = new BroadcastChannel(presentation_channel(selection.id));
    bc.onmessage = (event: MessageEvent<StageMessage | PresenterMessage>) => {
      const message = event.data;
      if (message.type === "state") {
        set_state(message.state);
        set_status(message.status);
        set_stage_open(true);
      } else if (message.type === "closed") set_stage_open(false);
    };
    bc.postMessage({ type: "hello" } satisfies PresenterMessage);
    channel.current = bc;
    return () => {
      clearTimeout(timeout);
      bc.close();
      channel.current = null;
    };
  }, [selection.id]);

  useEffect(() => {
    const timer = setInterval(() => set_now(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  function send(action: StepAction) {
    channel.current?.postMessage({ type: "command", action } satisfies PresenterMessage);
  }

  // Sunucu penceresinde de klavye ile ileri/geri.
  useEffect(() => {
    const on_key = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") send("next");
      else if (event.key === "ArrowLeft" || event.key === "PageUp") send("prev");
    };
    window.addEventListener("keydown", on_key);
    return () => window.removeEventListener("keydown", on_key);
  });

  const slide = current_slide(state, deck);
  // Sahnenin atlayacağı ürün (yayından kalkmış) "Sıradaki"de de atlanır: step ile aynı kural.
  const next = current_slide(step(state, deck, "next", "", new Set(status.unavailable)), deck);
  const counter = progress(slide, deck);
  const current = slide.kind === "product" ? deck[slide.index] : null;
  const ended = state.phase === "ended";
  const rehearsal = rehearsal_warning(state);
  const disabled = stage_open !== true || ended;
  const started = status.started_at ? Date.parse(status.started_at) : null;

  return (
    <div className={`${layout.stack_loose} ${styles.presenter}`}>
      <PresentationOfflineCache
        selection_id={selection.id}
        viewer_id={data.viewer_id}
        published={selection.status === "published"}
      />
      <header className={styles.header}>
        <h1 className={styles.title}>{selection.title}</h1>
        <dl className={styles.facts}>
          <div>
            <dt>İlerleme</dt>
            <dd data-testid="presenter-progress">
              {counter ? `${counter.current} / ${counter.total}` : slide_name(slide, deck)}
            </dd>
          </div>
          <div>
            <dt>Geçen süre</dt>
            <dd data-testid="presenter-elapsed">{started ? format_elapsed(now - started) : "—"}</dd>
          </div>
        </dl>
      </header>

      {stage_open === false ? <Notice tone="info" role="status" title={STAGE_CLOSED} /> : null}
      {!status.online ? <Notice tone="error" role="status" title={OFFLINE} /> : null}
      {rehearsal ? <Notice tone="info" role="status" title={rehearsal} /> : null}
      {ended ? <Notice tone="info" role="status" title="Sunum bitti" /> : null}
      {status.warnings.map((warning, i) => (
        <Notice key={i} tone="error" role="status" title={warning} />
      ))}

      <div className={styles.now}>
        <section
          aria-labelledby="presenter-current"
          className={`${layout.box} ${styles.current_box}`}
        >
          <h2 id="presenter-current" className={styles.label}>
            Şu an sahnede
          </h2>
          <p key={slide_name(slide, deck)} className={styles.current}>
            {slide_name(slide, deck)}
          </p>
          {current ? (
            <p className={styles.note} data-testid="presenter-note">
              {current.note?.trim() ? current.note : NO_NOTE}
            </p>
          ) : null}
        </section>

        <section aria-labelledby="presenter-next" className={`${layout.box} ${styles.next_box}`}>
          <h2 id="presenter-next" className={styles.label}>
            Sıradaki
          </h2>
          <p className={styles.next}>
            {slide.kind === "closing" ? "Sunumun sonu" : slide_name(next, deck)}
          </p>
        </section>
      </div>

      <div className={styles.nav}>
        <Button variant="secondary" onClick={() => send("prev")} disabled={disabled}>
          Önceki
        </Button>
        <Button onClick={() => send("next")} disabled={disabled}>
          Sonraki
        </Button>
      </div>

      <section aria-labelledby="presenter-jump" className={layout.stack_tight}>
        <h2 id="presenter-jump" className={styles.label}>
          Ürüne atla
        </h2>
        <ol className={`${layout.plain_list} ${styles.jump}`}>
          {deck.map((product, index) => (
            <li key={product.product_id}>
              <Button
                variant="text"
                disabled={disabled}
                aria-current={current?.product_id === product.product_id ? "step" : undefined}
                onClick={() => send({ jump: index + 1 })}
              >
                {index + 1}. {product.name}
              </Button>
            </li>
          ))}
        </ol>
      </section>

      {data.excluded.length > 0 ? (
        <section aria-labelledby="presenter-excluded" className={layout.stack_tight}>
          <h2 id="presenter-excluded" className={styles.label}>
            Yayında olmadığı için sunuma alınmayanlar
          </h2>
          <ul className={layout.plain_list}>
            {data.excluded.map((name) => (
              <li key={name} className={layout.muted}>
                {name}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
