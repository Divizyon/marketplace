"use client";

import { useEffect } from "react";
import {
  clear_offline_pages,
  forget_offline_pages,
  OFFLINE_MAX_AGE_MS,
  prune_offline,
} from "../stage-cache";

const SW_PATH = "/sw.js";

/**
 * Supabase oturum çerezi: `sb-<proje>-auth-token`, büyükse `.0`, `.1` parçaları (@supabase/ssr
 * varsayılanı, `httpOnly: false`; lib/supabase özel ad vermiyor). Yetki kontrolü değildir: yalnızca
 * çıkış yapılmış cihazda kopyanın kalmaması için. `signOut` çerezi siler ama `/login`'e ayrı istek
 * gitmez (redirect eylem yanıtında gelir), SW o yüzden çıkışı göremez.
 */
const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;
const has_session = () =>
  document.cookie.split(";").some((pair) => {
    const [name, ...value] = pair.trim().split("=");
    return SESSION_COOKIE.test(name) && value.join("=") !== "";
  });
const SIGNED_OUT_RELOAD = "presentation-signed-out-reload";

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
 * Oturum çerezi yoksa her şeyi siler. Anahtar kapalıysa SW'yi ve sayfa kopyalarını kaldırır
 * (kurulu cihazlar dahil).
 */
export function PresentationOfflineCache({ selection_id, viewer_id, published }: Props) {
  useEffect(() => {
    void sync(selection_id, viewer_id, published).catch(() => undefined);
  }, [selection_id, viewer_id, published]);
  return null;
}

async function sync(selection_id: string, viewer_id: string, published: boolean) {
  const sw = "serviceWorker" in navigator ? navigator.serviceWorker : null;
  if (!has_session()) {
    // Oturum yok (çıkış yapılmış): sayfa önbellekten gelmiştir. Her şey silinir; sekme başına bir kez
    // yenilenir ki ekrandaki kopya kalmasın (ağ yoksa tarayıcının hata sayfası, varsa /login).
    await prune_offline(null);
    if (reload_once()) window.location.reload();
    return;
  }
  forget_reload();
  if (!offline_enabled()) {
    const registrations = sw ? await sw.getRegistrations() : [];
    await Promise.all(registrations.filter(is_ours).map((r) => r.unregister()));
    // Sayfa kopyaları gider; açık kullanıcının yerel kaydı ve kapakları (T-075) kalır.
    await Promise.all([clear_offline_pages(), prune_offline(viewer_id, selection_id)]);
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

function reload_once(): boolean {
  try {
    if (sessionStorage.getItem(SIGNED_OUT_RELOAD)) return false;
    sessionStorage.setItem(SIGNED_OUT_RELOAD, "1");
    return true;
  } catch {
    return false;
  }
}

function forget_reload() {
  try {
    sessionStorage.removeItem(SIGNED_OUT_RELOAD);
  } catch {
    // Depolama kapalı: koruma da yok.
  }
}

const is_ours = (registration: ServiceWorkerRegistration) =>
  [registration.active, registration.waiting, registration.installing].some(
    (worker) => worker && new URL(worker.scriptURL).pathname === SW_PATH,
  );
