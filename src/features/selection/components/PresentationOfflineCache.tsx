"use client";

import { useEffect } from "react";
import { forget_offline_pages, OFFLINE_MAX_AGE_MS, prune_offline } from "../stage-cache";

const SW_PATH = "/sw.js";

/**
 * Kapatma anahtarı: `NEXT_PUBLIC_PRESENTATION_OFFLINE="off"`. Build'e gömülür; değer değişince
 * yeniden deploy gerekir. Tanımsızsa açık.
 */
export const offline_enabled = () => process.env.NEXT_PUBLIC_PRESENTATION_OFFLINE !== "off";

type Props = { selection_id: string; viewer_id: string; published: boolean };

/**
 * İnternetsiz yenileme (T-107 · AC-4.2.5-02). Ekranda bir şey çizmez. Her açılışta başka kullanıcının
 * ve süresi geçmiş kayıtları siler. Yalnızca yayındaki seçkide SW'yi kaydeder ve bu sayfayla
 * yüklenen /_next/static dosyalarını SW'ye yazdırır; yayında değilse sayfa kopyalarını siler.
 * Anahtar kapalıysa SW'yi kaldırır ve tüm sunum kayıtlarını siler (kurulu cihazlar dahil).
 */
export function PresentationOfflineCache({ selection_id, viewer_id, published }: Props) {
  useEffect(() => {
    void sync(selection_id, viewer_id, published).catch(() => undefined);
  }, [selection_id, viewer_id, published]);
  return null;
}

async function sync(selection_id: string, viewer_id: string, published: boolean) {
  const sw = "serviceWorker" in navigator ? navigator.serviceWorker : null;
  if (!offline_enabled()) {
    const registrations = sw ? await sw.getRegistrations() : [];
    await Promise.all(registrations.filter(is_ours).map((r) => r.unregister()));
    await prune_offline(null);
    return;
  }
  await prune_offline(viewer_id, selection_id);
  if (!published) return forget_offline_pages(selection_id);
  if (!sw) return;
  const version = encodeURIComponent(process.env.SW_VERSION ?? "dev");
  await sw.register(`${SW_PATH}?v=${version}&ttl=${OFFLINE_MAX_AGE_MS}`, {
    scope: "/",
    updateViaCache: "none",
  });
  const registration = await sw.ready;
  const assets = performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name, location.origin))
    .filter((url) => url.origin === location.origin && url.pathname.startsWith("/_next/static/"))
    .map((url) => url.href);
  registration.active?.postMessage({
    type: "warm",
    viewer: viewer_id,
    urls: [location.pathname, ...assets],
  });
}

const is_ours = (registration: ServiceWorkerRegistration) =>
  [registration.active, registration.waiting, registration.installing].some(
    (worker) => worker && new URL(worker.scriptURL).pathname === SW_PATH,
  );
