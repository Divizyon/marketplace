"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatDate } from "@/shared/format";
import { Button } from "@/shared/ui/Button";
import dialog_styles from "@/shared/ui/dialog.module.css";
import { SELECTION_DETAIL_PATH } from "../paths";
import {
  closing_info,
  current_slide,
  end_presentation,
  progress,
  start_presentation,
  step,
  type StepAction,
} from "../presentation";
import { save_presentation_state, type PresentationUpdate } from "../presentation-actions";
import type { StageData } from "../queries";
import type { PresentationState } from "../types";
import styles from "./PresentationStage.module.css";
import { StageProductQr } from "./StageProductQr";

/** Fare bu süre hareketsiz kalınca imleç ve butonlar gizlenir (AC-4.2.1-02, AC-4.2.2-01). */
export const IDLE_HIDE_MS = 3000;
/** Sunum durumu yazılamazsa (ağ) yeniden deneme aralığı. Sahne beklemez. */
export const RETRY_MS = 2000;

const NEXT_KEYS = new Set(["ArrowRight", "PageDown", " "]);
const PREV_KEYS = new Set(["ArrowLeft", "PageUp"]);

/** Aynı bilgisayardaki sahne ve sunucu pencerelerinin eşitlendiği kanal (T-074, T-075 zemini). */
export const presentation_channel = (selection_id: string) => `presentation:${selection_id}`;

type KeyboardLock = { lock(codes: string[]): Promise<void>; unlock(): void };

function keyboard(): KeyboardLock | undefined {
  return (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
}

function to_update(state: PresentationState): PresentationUpdate {
  return {
    phase: state.phase === "not_started" ? "opening" : state.phase,
    current_product_id: state.current_product_id,
  };
}

/**
 * Sahne ekranı (US-4.2.1, US-4.2.2). Doğruluk kaynağı sunucudaki sunum durumudur; her geçişte
 * önce ekran değişir, sonra aynı bilgisayardaki pencerelere BroadcastChannel ile, sunucuya server
 * action ile yazılır. Sunucu yazımı başarısız olursa yalnızca son durum yeniden gönderilir.
 * Tüm slaytlar baştan çizilir, görseller ve QR'lar önceden yüklüdür: geçiş ağ beklemez.
 */
export function PresentationStage({ data }: { data: StageData }) {
  const { selection, deck } = data;
  const router = useRouter();
  const [state, set_state] = useState<PresentationState>(() =>
    data.presentation.state.phase === "not_started" || data.presentation.state.phase === "ended"
      ? start_presentation(selection, data.presentation.state.updated_at)
      : data.presentation.state,
  );
  const state_ref = useRef(state);
  const channel = useRef<BroadcastChannel | null>(null);
  const pending = useRef<PresentationUpdate | null>(null);
  const sending = useRef(false);
  const alive = useRef(true);
  const list = useRef<HTMLDialogElement>(null);
  const [typed, set_typed] = useState("");
  const [active, set_active] = useState(true);
  const [fullscreen, set_fullscreen] = useState(false);

  async function flush() {
    if (sending.current) return;
    sending.current = true;
    while (pending.current && alive.current) {
      const update = pending.current;
      try {
        const result = await save_presentation_state(selection.id, update);
        if (!result.ok) console.error("[selection] sunum durumu reddedildi", update);
        if (pending.current === update) pending.current = null;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
    sending.current = false;
  }

  function apply(next: PresentationState) {
    state_ref.current = next;
    set_state(next);
    channel.current?.postMessage(next);
    pending.current = to_update(next);
    void flush();
  }

  function go(action: StepAction) {
    const next = step(state_ref.current, deck, action, new Date().toISOString());
    if (next !== state_ref.current) apply(next);
  }

  async function finish() {
    const ended = end_presentation(state_ref.current, new Date().toISOString());
    state_ref.current = ended;
    set_state(ended);
    channel.current?.postMessage(ended);
    // Sayfadan çıkmadan önce bitişi doğrudan yaz; sıradaki eski durum gönderilmez.
    pending.current = null;
    await save_presentation_state(selection.id, to_update(ended)).catch(() => null);
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    router.push(SELECTION_DETAIL_PATH(selection.id));
  }

  function open_list() {
    list.current?.showModal();
    // Tam ekranda Esc'yi tarayıcı yakalar; liste açıkken Esc yalnızca listeyi kapatsın (AC-4.2.2-03).
    if (document.fullscreenElement)
      keyboard()
        ?.lock(["Escape"])
        .catch(() => {});
  }

  function close_list() {
    keyboard()?.unlock();
    if (list.current?.open) list.current.close();
  }

  // Sunucuya ilk durum (başlatma ya da kaldığı yerden devam) ve pencereler arası eşitleme.
  useEffect(() => {
    alive.current = true;
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(presentation_channel(selection.id));
      bc.onmessage = (event: MessageEvent<PresentationState>) => {
        state_ref.current = event.data;
        set_state(event.data);
      };
      channel.current = bc;
    }
    pending.current = to_update(state_ref.current);
    void flush();
    return () => {
      alive.current = false;
      channel.current?.close();
      channel.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnızca açılışta
  }, [selection.id]);

  // Tam ekran: izin verilmezse sade görünüm ve "Tam ekrana geç" butonu (AC-4.2.1-02).
  useEffect(() => {
    const sync = () => set_fullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  // Fare hareketsizse imleç ve butonlar gizlenir.
  useEffect(() => {
    let timer = setTimeout(() => set_active(false), IDLE_HIDE_MS);
    const wake = () => {
      set_active(true);
      clearTimeout(timer);
      timer = setTimeout(() => set_active(false), IDLE_HIDE_MS);
    };
    window.addEventListener("mousemove", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousemove", wake);
    };
  }, []);

  // Klavye ve sunum kumandası (AC-4.2.2-01/03).
  useEffect(() => {
    const on_key = (event: KeyboardEvent) => {
      if (list.current?.open || event.altKey || event.ctrlKey || event.metaKey) return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("button") &&
        event.key === " "
      )
        return;
      if (NEXT_KEYS.has(event.key)) {
        event.preventDefault();
        go("next");
      } else if (PREV_KEYS.has(event.key)) {
        event.preventDefault();
        go("prev");
      } else if (/^[0-9]$/.test(event.key)) {
        set_typed((t) => (t + event.key).slice(-3));
      } else if (event.key === "Enter" && typed) {
        event.preventDefault();
        go({ jump: Number(typed) });
        set_typed("");
      } else if (event.key === "Escape") {
        set_typed("");
      } else if (event.key.toLowerCase() === "l") {
        open_list();
      }
    };
    window.addEventListener("keydown", on_key);
    return () => window.removeEventListener("keydown", on_key);
  });

  const slide = current_slide(state, deck);
  const counter = progress(slide, deck);
  const closing = closing_info(selection);

  return (
    <div className={`${styles.stage} ${active ? "" : styles.idle}`} data-testid="stage">
      <section className={styles.slide} hidden={slide.kind !== "opening"} aria-label="Açılış">
        <h1 className={styles.title}>{selection.title}</h1>
        <p className={styles.lead}>{formatDate(selection.event_date)}</p>
        {selection.description ? <p className={styles.lead}>{selection.description}</p> : null}
      </section>

      {deck.map((product, index) => (
        <section
          key={product.product_id}
          className={styles.product}
          hidden={slide.kind !== "product" || slide.index !== index}
          aria-label={product.name}
        >
          {product.cover_url ? (
            // İmzalı kısa ömürlü URL: next/image kullanılmaz. Ad başlıkta okunur, görsel süstür.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.cover_url} alt="" loading="eager" className={styles.cover} />
          ) : (
            <div aria-hidden="true" className={styles.cover} />
          )}
          <div className={styles.text}>
            <h2 className={styles.title}>{product.name}</h2>
            {product.summary ? <p className={styles.lead}>{product.summary}</p> : null}
            {product.link ? (
              <StageProductQr
                link={product.link}
                label={`${product.name} ürün sayfasının QR kodu`}
              />
            ) : null}
          </div>
        </section>
      ))}

      <section className={styles.slide} hidden={slide.kind !== "closing"} aria-label="Kapanış">
        <h2 className={styles.title}>{selection.title}</h2>
        <p className={styles.lead}>{closing.text}</p>
        {closing.show_link && data.selection_link ? (
          <StageProductQr link={data.selection_link} label="Seçki sayfasının QR kodu" />
        ) : null}
      </section>

      {counter ? (
        <p className={styles.progress} aria-live="polite">
          {counter.current} / {counter.total}
        </p>
      ) : null}
      {typed ? (
        <p className={styles.typed} aria-live="polite">
          Ürün {typed} · Enter
        </p>
      ) : null}

      <div className={styles.controls}>
        <Button variant="secondary" onClick={() => go("prev")} disabled={slide.kind === "opening"}>
          Önceki
        </Button>
        <Button variant="secondary" onClick={() => go("next")} disabled={slide.kind === "closing"}>
          Sonraki
        </Button>
        <Button variant="secondary" onClick={open_list}>
          Ürüne atla (L)
        </Button>
        {fullscreen ? null : (
          <Button
            variant="secondary"
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
          >
            Tam ekrana geç
          </Button>
        )}
        <Button onClick={finish}>Sunumu bitir</Button>
      </div>

      <dialog
        ref={list}
        className={dialog_styles.dialog}
        aria-label="Ürüne atla"
        onClose={() => keyboard()?.unlock()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close_list();
          }
        }}
      >
        <div className={dialog_styles.body}>
          <ol className={styles.list}>
            {deck.map((product, index) => (
              <li key={product.product_id}>
                <Button
                  variant="text"
                  onClick={() => {
                    go({ jump: index + 1 });
                    close_list();
                  }}
                >
                  {index + 1}. {product.name}
                </Button>
              </li>
            ))}
          </ol>
          <Button variant="secondary" onClick={close_list}>
            Kapat
          </Button>
        </div>
      </dialog>
    </div>
  );
}
