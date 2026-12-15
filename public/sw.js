// Sunum Service Worker'ı (T-107 · AC-4.2.5-02). Elle yazıldı, paket yok.
// Yalnızca iki sunum sayfasını (sayfa isteği) ve bu sayfaların /_next/static dosyalarını yönetir.
// Başka sayfa, API/RPC, server action ve Supabase isteklerine dokunmaz. Sayfayı kendi başına
// yazmaz: yalnızca kayıt bileşeninin (PresentationOfflineCache) `warm` mesajıyla verdiği adresleri.
// Önbellekler: `presentation-sw:<sürüm>:user:<kullanıcı>` (sayfa kopyaları) ve
// `presentation-sw:<sürüm>:static`. Kapaklar sayfadan yazılır: `presentation:<kullanıcı>:<seçki>`.

const params = new URL(self.location.href).searchParams;
const VERSION = params.get("v") || "dev";
// Kopya ömrü stage-cache.ts'teki OFFLINE_MAX_AGE_MS'den kayıt adresiyle gelir; yoksa kopya servis edilmez.
const MAX_AGE_MS = Number(params.get("ttl")) || 0;
// Ağ yanıt vermezse (Wi-Fi bağlı, internet yok: fetch hata vermez, takılır) geçerli kopyaya düşme süresi.
const NETWORK_TIMEOUT_MS = 10_000;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// Saklanan sayfalar. "/presenter saklanmasın" kararında yalnızca bu satır değişir.
const CACHED_PAGE = new RegExp(`^/review/selections/(${UUID})/(present|presenter)$`, "i");
const VIEWER = new RegExp(`^${UUID}$`, "i");
const STATIC = /^\/_next\/static\//;
const SW_PREFIX = "presentation-sw:";
const USER_PREFIX = `${SW_PREFIX}${VERSION}:user:`;
const STATIC_CACHE = `${SW_PREFIX}${VERSION}:static`;
const COVER_PREFIX = "presentation:";
const CACHED_AT = "x-cached-at";

const same_origin = (url) => url.origin === self.location.origin;
const is_page = (url) => same_origin(url) && url.search === "" && CACHED_PAGE.test(url.pathname);
const user_caches = async () =>
  (await caches.keys()).filter((name) => name.startsWith(SW_PREFIX) && name.includes(":user:"));

self.addEventListener("install", () => void self.skipWaiting());

// Eski sürümlerin önbellekleri silinir: eski JS takılı kalmaz.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const current = `${SW_PREFIX}${VERSION}:`;
      const old = names.filter((n) => n.startsWith(SW_PREFIX) && !n.startsWith(current));
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (!same_origin(url)) return;
  // Giriş sayfasına giden her istek (sayfa, RSC, form): oturum bitti ya da değişiyor.
  if (url.pathname === "/login") return void event.waitUntil(clear_all());
  if (request.method !== "GET") return;
  if (request.mode === "navigate" && is_page(url)) return void event.respondWith(page(event));
  if (STATIC.test(url.pathname)) event.respondWith(asset(event));
});

self.addEventListener("message", (event) => {
  const { type, viewer, urls } = event.data ?? {};
  if (type !== "warm" || !VIEWER.test(String(viewer)) || !Array.isArray(urls)) return;
  event.waitUntil(warm(String(viewer), urls));
});

/** Önce ağ. Kopya yalnızca ağ hata verirse ya da geçerli kopya varken 10 sn yanıt gelmezse. */
function page(event) {
  const url = event.request.url;
  const network = fetch(event.request).then(async (response) => {
    await settle(url, response);
    return response;
  });
  event.waitUntil(network.catch(() => undefined));
  return network_or_copy(url, network);
}

async function network_or_copy(url, network) {
  const copy = await find_copy(url);
  if (!copy) return network;
  let timer;
  const timeout = new Promise((resolve) => (timer = setTimeout(resolve, NETWORK_TIMEOUT_MS, copy)));
  try {
    return await Promise.race([network, timeout]);
  } catch {
    return copy;
  } finally {
    clearTimeout(timer);
  }
}

/** Ağdan gelen yanıta göre temizlik: yönlendirme (→ /login) her şeyi, 401/403/404 o kopyayı siler. */
async function settle(url, response) {
  const status = response.status;
  if (
    response.type === "opaqueredirect" ||
    response.redirected ||
    (status >= 300 && status < 400)
  ) {
    return clear_all();
  }
  if (status === 401 || status === 403 || status === 404) {
    await Promise.all((await user_caches()).map(async (n) => (await caches.open(n)).delete(url)));
  }
}

/** Tek kullanıcının, bu sürümün, 8 saatten genç kopyası. Süresi geçmişse kapaklarıyla silinir. */
async function find_copy(url) {
  const names = (await caches.keys()).filter((name) => name.startsWith(USER_PREFIX));
  if (names.length !== 1) return undefined; // birden çok kullanıcı izi: kimseninki servis edilmez
  const cache = await caches.open(names[0]);
  const copy = await cache.match(url, { ignoreVary: true });
  if (!copy) return undefined;
  const age = Date.now() - Number(copy.headers.get(CACHED_AT));
  if (MAX_AGE_MS > 0 && age >= 0 && age <= MAX_AGE_MS) return copy;
  const viewer = names[0].slice(USER_PREFIX.length);
  const selection = CACHED_PAGE.exec(new URL(url).pathname)[1];
  await Promise.all([cache.delete(url), caches.delete(`${COVER_PREFIX}${viewer}:${selection}`)]);
  return undefined;
}

async function clear_all() {
  const names = await caches.keys();
  const ours = names.filter((n) => n.startsWith(SW_PREFIX) || n.startsWith(COVER_PREFIX));
  await Promise.all(ours.map((name) => caches.delete(name)));
}

/** Hash'li dosyalar: sunum sayfası istiyorsa önce önbellek (tembel chunk ve font dahil), yoksa ağ. */
async function asset(event) {
  const client = event.clientId ? await self.clients.get(event.clientId) : undefined;
  if (!client || !is_page(new URL(client.url))) return fetch(event.request);
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const response = await fetch(event.request);
  // Kota dolu olsa da dosya ağdan gelmiştir: yazılamaması isteği bozmaz.
  if (response.status === 200) await cache.put(event.request, response.clone()).catch(() => {});
  return response;
}

/** Kayıt bileşeninin verdiği adresler: yalnızca iki sunum sayfası ve /_next/static yazılır. */
async function warm(viewer, urls) {
  const mine = `${USER_PREFIX}${viewer}`;
  const others = (await user_caches()).filter((name) => name !== mine);
  await Promise.all(others.map((name) => caches.delete(name)));
  await Promise.all(urls.map((raw) => warm_one(mine, String(raw)).catch(() => undefined)));
}

async function warm_one(mine, raw) {
  const url = new URL(raw, self.location.origin);
  if (is_page(url)) {
    const response = await fetch(url.href, { redirect: "manual", cache: "no-store" });
    await settle(url.href, response);
    if (response.status !== 200 || response.redirected) return;
    const headers = new Headers(response.headers);
    headers.set(CACHED_AT, String(Date.now()));
    const copy = new Response(await response.blob(), { status: 200, headers });
    await (await caches.open(mine)).put(url.href, copy);
  } else if (same_origin(url) && STATIC.test(url.pathname)) {
    const cache = await caches.open(STATIC_CACHE);
    if (await cache.match(url.href)) return;
    const response = await fetch(url.href);
    if (response.status === 200) await cache.put(url.href, response);
  }
}
