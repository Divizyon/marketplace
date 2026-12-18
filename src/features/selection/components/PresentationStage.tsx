"use client";

import { unstable_isUnrecognizedActionError, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatDate } from "@/shared/format";
import { Button } from "@/shared/ui/Button";
import dialog_styles from "@/shared/ui/dialog.module.css";
import { PRESENTER_PATH, SELECTION_DETAIL_PATH } from "../paths";
import {
  closing_info,
  current_slide,
  end_presentation,
  progress,
  skipped_products,
  start_presentation,
  step,
  type StepAction,
} from "../presentation";
import {
  get_public_status,
  save_presentation_end,
  save_presentation_start,
  save_presentation_state,
} from "../presentation-actions";
import type { StageData } from "../queries";
import { load_local, preload_covers, resume_from, save_local, type Desired } from "../stage-cache";
import {
  presentation_channel,
  type PresenterMessage,
  type StageMessage,
  type StageStatus,
} from "../stage-sync";
import type { PresentationState } from "../types";
import { PresentationOfflineCache } from "./PresentationOfflineCache";
import styles from "./PresentationStage.module.css";
import { StageCover } from "./StageCover";
import { StageProductQr } from "./StageProductQr";

/** Fare bu süre hareketsiz kalınca imleç ve butonlar gizlenir (AC-4.2.1-02, AC-4.2.2-01). */
export const IDLE_HIDE_MS = 3000;
/** Sunum durumu yazılamazsa (ağ) yeniden deneme aralığı. Sahne beklemez. */
export const RETRY_MS = 2000;
/** Sunum sırasında ürünlerin yayın durumu bu aralıkla kontrol edilir (AC-4.2.5-04). */
export const PUBLIC_CHECK_MS = 10_000;
/** Önceki koşunun bitişi bu kadar ardışık denemede yazılamazsa sunucu görünümü uyarılır. */
export const END_WARN_AFTER = 3;

const NEXT_KEYS = new Set(["ArrowRight", "PageDown", " "]);
const PREV_KEYS = new Set(["ArrowLeft", "PageUp"]);

export const POPUP_BLOCKED = "Tarayıcı pencereyi engelledi, açılır pencerelere izin verin";

type KeyboardLock = { lock(codes: string[]): Promise<void>; unlock(): void };

function keyboard(): KeyboardLock | undefined {
  return (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
}

/** Yeni build'e geçmek için yenileme sekme başına bir kez: döngü olmaz (sessionStorage). */
const reload_key = (selection_id: string) => `presentation-reload:${selection_id}`;

function reload_once(selection_id: string): boolean {
  try {
    if (sessionStorage.getItem(reload_key(selection_id))) return false;
    sessionStorage.setItem(reload_key(selection_id), "1");
    return true;
  } catch {
    return false;
  }
}

function forget_reload(selection_id: string) {
  try {
    sessionStorage.removeItem(reload_key(selection_id));
  } catch {
    // Depolama kapalı: koruma da yok.
  }
}

function to_desired(state: PresentationState): Desired {
  if (state.phase === "live") return { phase: "live", product_id: state.current_product_id };
  return { phase: state.phase === "closing" ? "closing" : "opening", product_id: null };
}

const revoke = (url: string | null) => {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sahne ekranı (US-4.2.1, US-4.2.2, US-4.2.3). Doğruluk kaynağı veritabanındaki sunum kaydıdır; sahne
 * tek yazardır. Her geçişte önce ekran değişir, sonra aynı bilgisayardaki pencerelere
 * BroadcastChannel ile, sunucuya koşullu yazımla (kaydın sürümü) gider. Yazım başarısızsa yalnızca
 * son durum yeniden gönderilir; sürüm değişmişse güncel sürümle bir kez daha denenir. Tüm slaytlar
 * baştan çizilir, görseller ve QR'lar önceden yüklüdür: geçiş ağ beklemez.
 */
export function PresentationStage({ data }: { data: StageData }) {
  const { selection, deck } = data;
  const router = useRouter();
  const [state, set_state] = useState<PresentationState>(() => {
    const initial = data.presentation.state;
    return initial.phase === "not_started" || initial.phase === "ended"
      ? start_presentation(selection, initial.updated_at)
      : initial;
  });
  const state_ref = useRef(state);
  const channel = useRef<BroadcastChannel | null>(null);
  const version = useRef(data.presentation.version);
  const status = useRef<StageStatus>({
    online: true,
    pending: false,
    started_at: data.presentation.started_at,
    warnings: [],
    unavailable: [],
  });
  const pending = useRef<Desired | null>(null);
  /** Sunum başlatıldı (ya da sürdürüldü); yazımlar bundan sonra gider. */
  const ready = useRef(false);
  /** Sunum başka yerde bitirildi ya da bu sahne bitirdi: yazım yok. */
  const halted = useRef(false);
  /** Bu sahnede bitirildi ama bitiş ağ yüzünden yazılamadı: ağ gelince yazılır. */
  const end_unsent = useRef(false);
  /** Sayfa sunucudan farklı bir build'den: yazımlar durur, geçişler yerelde birikir (T-107). */
  const outdated = useRef(false);
  const stale_retry = useRef<Desired | null>(null);
  const sending = useRef(false);
  const alive = useRef(true);
  /** Sunum sırasında yayından kalkan ürünler: ileri/geri bunları atlar. */
  const unavailable = useRef(new Set<string>());
  const [covers, set_covers] = useState<Map<string, string | null> | null>(null);
  const list = useRef<HTMLDialogElement>(null);
  const [typed, set_typed] = useState("");
  const [active, set_active] = useState(true);
  const [fullscreen, set_fullscreen] = useState(false);
  const [popup_blocked, set_popup_blocked] = useState(false);

  /** Durum ve yazım durumu sunucu görünümüne (ve diğer sahne pencerelerine). Not içermez. */
  function publish() {
    status.current = { ...status.current, pending: pending.current !== null };
    const message: StageMessage = {
      type: "state",
      state: state_ref.current,
      status: status.current,
    };
    channel.current?.postMessage(message);
    save_local(data.viewer_id, selection.id, {
      state: state_ref.current,
      version: version.current,
      pending: pending.current,
    });
  }

  function set_status(patch: Partial<StageStatus>) {
    status.current = { ...status.current, ...patch };
    publish();
  }

  /** Yalnızca sunucu görünümünde görünür; sahnede uyarı gösterilmez (AC-4.2.5-05). */
  function warn(text: string) {
    set_status({ warnings: [...status.current.warnings, text] });
  }

  function show(next: PresentationState) {
    state_ref.current = next;
    set_state(next);
    publish();
  }

  async function flush() {
    if (sending.current || !ready.current) return;
    sending.current = true;
    while (pending.current && alive.current && !halted.current && !outdated.current) {
      const want = pending.current;
      let result;
      try {
        result = await save_presentation_state(
          selection.id,
          version.current,
          want.phase,
          want.product_id,
        );
      } catch (error) {
        if (stale_build(error)) break;
        if (status.current.online) set_status({ online: false });
        await sleep(RETRY_MS);
        continue;
      }
      if (!status.current.online) set_status({ online: true });
      if (pending.current === want) pending.current = null;
      if (result.ok) {
        version.current = result.version;
      } else if (result.reason === "stale" && result.current?.state.phase !== "ended") {
        // Sürüm değişmiş (başka pencere ya da cihaz): sahnenin son durumu güncel sürümle bir kez daha.
        if (result.current && stale_retry.current !== want) {
          stale_retry.current = want;
          version.current = result.current.version;
          pending.current ??= want;
        } else
          warn("Sunum durumu kaydedilemedi: sunum başka bir pencereden ya da cihazdan değişti.");
      } else if (result.reason === "product_not_public") {
        mark_unavailable([result.product_id]);
      } else if (result.reason === "stale") {
        halted.current = true;
        warn("Sunum başka bir yerde bitirildi ya da seçki kapatıldı; geçişler kaydedilmiyor.");
      } else {
        warn("Sunum durumu kaydedilemedi.");
      }
    }
    sending.current = false;
    publish();
  }

  function apply(next: PresentationState) {
    show(next);
    if (halted.current) return;
    pending.current = to_desired(next);
    void flush();
  }

  const product_name = (id: string) => deck.find((p) => p.product_id === id)?.name ?? "Bir ürün";

  function go(action: StepAction) {
    const now = new Date().toISOString();
    const next = step(state_ref.current, deck, action, now, unavailable.current);
    if (next === state_ref.current) return;
    for (const id of skipped_products(state_ref.current, next, deck, unavailable.current))
      warn(`${product_name(id)} yayında olmadığı için atlandı`);
    apply(next);
  }

  /**
   * Yayından kalkan ürünler bundan sonra atlanır. Sahnedeki ürün kalkarsa sahnede kalır, yalnızca
   * sunucu uyarılır (AC-4.2.5-04/05). 23514 product_not_public de buraya gelir.
   */
  function mark_unavailable(ids: string[]) {
    for (const id of ids) {
      if (unavailable.current.has(id)) continue;
      unavailable.current.add(id);
      status.current = { ...status.current, unavailable: [...unavailable.current] };
      const on_stage = state_ref.current.current_product_id === id;
      warn(
        on_stage
          ? `${product_name(id)} vitrinden kaldırıldı; sahnede kalıyor, geçince bir daha gösterilmeyecek`
          : `${product_name(id)} vitrinden kaldırıldı; sunumda atlanacak`,
      );
    }
  }

  async function check_public() {
    if (!navigator.onLine) return;
    try {
      const status = await get_public_status(selection.id);
      if (status) mark_unavailable(Object.keys(status).filter((id) => status[id] === false));
    } catch {
      // Ağ hatası: bir sonraki kontrolde yeniden.
    }
  }

  /**
   * Sunumu başlatır ya da süren koşuyu sürdürür (mükerrer çağrı güvenli). Biten sunum ya da yayından
   * sonra süren prova yeni koşu olarak açılır (`started_at` yenilenir). Yazımlar bundan sonra gider.
   */
  async function begin(end_first: boolean) {
    // Önceki koşu çevrimdışı bitirildiyse bitiş önce yazılır; ardından yeni koşu açılır.
    for (let failures = 1; end_first && alive.current; failures++) {
      const outcome = await write_end();
      if (outcome === "done") break;
      if (outcome === "rejected") {
        warn(
          "Önceki sunumun bitişi reddedildi (yetki ya da geçersiz kayıt); geçişler kaydedilmiyor.",
        );
        return;
      }
      if (status.current.online) set_status({ online: false });
      if (failures === END_WARN_AFTER)
        warn("Önceki sunumun bitişi yazılamıyor; yeniden deneniyor, geçişler henüz kaydedilmiyor.");
      await sleep(RETRY_MS);
    }
    let retried = false;
    while (alive.current) {
      let result;
      try {
        result = await save_presentation_start(selection.id, version.current);
      } catch (error) {
        if (stale_build(error)) return;
        if (status.current.online) set_status({ online: false });
        await sleep(RETRY_MS);
        continue;
      }
      if (result.ok) {
        // Sahnede görünen durum korunur; yeni koşuda da sıradaki yazım onu kayda geçirir.
        version.current = result.snapshot.version;
        forget_reload(selection.id);
        set_status({ online: true, started_at: result.snapshot.started_at });
        ready.current = true;
        await flush();
        return;
      }
      if (result.reason === "stale" && result.current && !retried) {
        retried = true;
        version.current = result.current.version;
        continue;
      }
      warn("Sunum başlatılamadı; geçişler kaydedilmiyor.");
      return;
    }
  }

  /**
   * Bitişi yazar; sürüm değiştiyse güncel sürümle bir kez daha. Ağ yoksa `failed`: yerel kayıt bitmiş
   * durumda kalır, ağ gelince ya da sunum yeniden açılınca bitiş yine yazılır. 42501/22023 kalıcıdır:
   * `rejected`, yeniden denenmez.
   */
  async function write_end(): Promise<"done" | "failed" | "rejected"> {
    try {
      let result = await save_presentation_end(selection.id, version.current);
      if (!result.ok && result.reason === "stale" && result.current) {
        result = await save_presentation_end(selection.id, result.current.version);
      }
      if (result.ok) version.current = result.version;
      end_unsent.current = false;
      return !result.ok && result.reason === "rejected" ? "rejected" : "done";
    } catch {
      // Farklı build'de de yenilenmez: "Sunumu bitir" sayfadan çıkar; bitiş açılışta yeniden yazılır.
      end_unsent.current = true;
      return "failed";
    }
  }

  /**
   * Sayfa sunucudakinden farklı bir build'den (ör. deploy'dan önce alınmış internetsiz kopya):
   * eylem kimliği tanınmaz, tekrar denemek boşunadır. Yazımlar durur, bekleyen yazım localStorage'da
   * kalır; sayfa bir kez yenilenir ve güncel sayfa yerel kaydı `resume_from` ile geri yükler.
   */
  function stale_build(error: unknown): boolean {
    if (!unstable_isUnrecognizedActionError(error) || !navigator.onLine) return false;
    outdated.current = true;
    publish();
    if (reload_once(selection.id)) window.location.reload();
    else warn("Sayfa güncel değil; geçişler kaydedilmiyor. Sayfayı yenile.");
    return true;
  }

  async function finish() {
    halted.current = true;
    pending.current = null;
    show(end_presentation(state_ref.current, new Date().toISOString()));
    // Sayfadan çıkmadan önce bitişi yaz; ağ yoksa sahne yine kapanır.
    await write_end();
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    router.push(SELECTION_DETAIL_PATH(selection.id));
  }

  /** Sunucu görünümü ayrı penceredir; ikinci ekrana taşınabilir (AC-4.2.4-01). */
  function open_presenter() {
    const opened = window.open(PRESENTER_PATH(selection.id), `presenter:${selection.id}`, "popup");
    set_popup_blocked(!opened);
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

  // Sunumu başlatma (ya da kaldığı yerden sürdürme) ve pencereler arası eşitleme.
  useEffect(() => {
    alive.current = true;
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(presentation_channel(selection.id));
      bc.onmessage = (event: MessageEvent<StageMessage | PresenterMessage>) => {
        const message = event.data;
        if (message.type === "hello") publish();
        else if (message.type === "command") go(message.action);
        else if (message.type === "state") {
          // Aynı seçkinin başka bir sahne penceresi: yalnızca görüntü eşitlenir.
          state_ref.current = message.state;
          set_state(message.state);
        }
      };
      channel.current = bc;
    }
    // Sahne kapanırsa sunucu görünümü komutları kapatır.
    const closed = () => channel.current?.postMessage({ type: "closed" } satisfies StageMessage);
    window.addEventListener("pagehide", closed);
    // Yenilemede ya da yeniden açılışta: yerel kayıt DB sürümüne dayanıyorsa kaldığı yerden.
    const local = resume_from(load_local(data.viewer_id, selection.id), data.presentation.version);
    // Yerel kayıt bitmişse bitiş DB'ye hiç gitmemiştir: geri yüklenmez, yeni koşu açılışla başlar.
    const end_first = local?.state.phase === "ended";
    const restored = end_first
      ? start_presentation(selection, new Date().toISOString())
      : local?.state;
    if (restored) {
      state_ref.current = restored;
      // localStorage sunucuda yok: ilk çizim DB durumuyla, yerel durum hydration'dan sonra.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      set_state(restored);
    }
    pending.current = local && !end_first ? local.pending : to_desired(state_ref.current);
    publish();
    void begin(end_first);
    const offline = () => set_status({ online: false });
    const online = () => {
      if (halted.current && end_unsent.current) void write_end();
      void flush();
      void check_public();
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    const checker = setInterval(() => void check_public(), PUBLIC_CHECK_MS);
    return () => {
      alive.current = false;
      clearInterval(checker);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      closed();
      window.removeEventListener("pagehide", closed);
      channel.current?.close();
      channel.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnızca açılışta
  }, [selection.id]);

  // Kapaklar sunum başında indirilip önbelleğe alınır; bitene kadar "Sunum hazırlanıyor".
  useEffect(() => {
    let cancelled = false;
    let urls: (string | null)[] = [];
    void preload_covers(
      data.viewer_id,
      selection.id,
      deck.map((p) => ({ product_id: p.product_id, url: p.cover_url })),
      data.covers_withheld,
    ).then((map) => {
      urls = [...map.values()];
      if (cancelled) urls.forEach(revoke);
      else set_covers(map);
    });
    return () => {
      cancelled = true;
      urls.forEach(revoke);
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
      <PresentationOfflineCache
        selection_id={selection.id}
        viewer_id={data.viewer_id}
        published={selection.status === "published"}
      />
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
          <StageCover
            key={covers?.get(product.product_id) ?? product.cover_url}
            src={covers?.get(product.product_id) ?? product.cover_url}
            name={product.name}
          />
          <div className={styles.text}>
            <h2 className={styles.title}>{product.name}</h2>
            {product.team_name || product.maturity ? (
              <p className={styles.meta}>
                {product.team_name ? <span>{product.team_name}</span> : null}
                {product.maturity ? (
                  <span className={styles.maturity}>{product.maturity}</span>
                ) : null}
              </p>
            ) : null}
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
        <Button variant="secondary" onClick={open_presenter}>
          Sunucu Görünümünü Aç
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
        {popup_blocked ? (
          <p className={styles.controls_notice} role="alert">
            {POPUP_BLOCKED}
          </p>
        ) : null}
      </div>

      {covers ? null : (
        <p className={styles.preparing} role="status">
          Sunum hazırlanıyor
        </p>
      )}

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
