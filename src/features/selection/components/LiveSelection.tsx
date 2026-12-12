"use client";

import { useEffect, useState } from "react";
import { SELECTION_STATE_PATH } from "../paths";
import type { ViewerView } from "../queries";
import { LiveSelectionView } from "./LiveSelectionView";
import { SelectionUnavailable } from "./SelectionUnavailable";

/** Yoklama aralığı (Tech Lead kararı: 2 sn polling, Realtime yok). */
export const POLL_INTERVAL_MS = 2000;
/**
 * Hatadan sonra bekleme en fazla bu kadar. En kötü durum: ağ geldiği anda başlayan istek asılı kalır,
 * FETCH_TIMEOUT_MS'de kesilir, MAX_BACKOFF_MS sonra yeniden sorulur; toplam 5 sn + yanıt süresi (AC-4.2.5-03).
 */
export const MAX_BACKOFF_MS = 2_500;
/** Yanıt gelmeyen istek bu sürede kesilir ve hata sayılır. */
export const FETCH_TIMEOUT_MS = 2_500;

type Props = {
  selection_id: string;
  selection: { title: string; event_date: string };
  initial: { version: string; view: ViewerView };
};

/**
 * Canlı takip (AC-4.3.2-02/04): 2 sn'de bir sürümle (If-None-Match) sorar, değişiklik yoksa sunucu
 * gövdesiz 304 döner. Sekme gizliyken durur, görünür olunca hemen sorar. Hata ya da `offline`
 * olayında "Bağlantı yeniden kuruluyor" gösterir; ilk başarılı yanıtta güncel duruma eşitlenir.
 */
export function LiveSelection({ selection_id, selection, initial }: Props) {
  const [view, set_view] = useState(initial.view);
  const [closed, set_closed] = useState<"unavailable" | "not_found" | null>(null);
  const [reconnecting, set_reconnecting] = useState(false);

  useEffect(() => {
    let version = initial.version;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    let stopped = false;

    const schedule = () => {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      const wait =
        failures === 0
          ? POLL_INTERVAL_MS
          : Math.min(POLL_INTERVAL_MS * 2 ** failures, MAX_BACKOFF_MS);
      timer = setTimeout(poll, wait);
    };

    async function poll() {
      if (busy || stopped) return;
      busy = true;
      try {
        const res = await fetch(SELECTION_STATE_PATH(selection_id), {
          cache: "no-store",
          headers: { "If-None-Match": version },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (res.status !== 304) {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const body = (await res.json()) as { kind: string; view?: ViewerView };
          if (body.kind === "found" && body.view) {
            version = res.headers.get("ETag") ?? version;
            set_view(body.view);
          } else if (body.kind === "unavailable" || body.kind === "not_found") {
            stopped = true;
            set_closed(body.kind);
          }
        }
        failures = 0;
        set_reconnecting(false);
      } catch {
        failures += 1;
        set_reconnecting(true);
      } finally {
        busy = false;
        schedule();
      }
    }

    const now = () => {
      clearTimeout(timer);
      void poll();
    };
    const on_visibility = () => {
      if (!document.hidden) now();
    };
    const on_offline = () => set_reconnecting(true);

    document.addEventListener("visibilitychange", on_visibility);
    window.addEventListener("online", now);
    window.addEventListener("offline", on_offline);
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", on_visibility);
      window.removeEventListener("online", now);
      window.removeEventListener("offline", on_offline);
    };
  }, [selection_id, initial.version]);

  if (closed) return <SelectionUnavailable kind={closed} />;
  return <LiveSelectionView selection={selection} view={view} reconnecting={reconnecting} />;
}
