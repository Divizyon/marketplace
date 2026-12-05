/**
 * Bağlantı erişilebilirlik kontrolü (T-009 · AC-1.2.2-03). Sunucudan dış adrese istek atar; kurallar:
 *  - docs/kararlar.md · B-15 (ne zaman, hangi yanıt başarılı)
 *  - AGENTS.md · Mimari ve güvenlik (yalnızca https, çözümlenen IP dahil özel ve iç ağ engeli,
 *    sınırlı yönlendirme, en fazla 10 sn, gövde okunmaz)
 *
 * Tasarım notları:
 *  - Global `fetch` yerine `node:https`: bağlantı kurulurken çözümlenen IP `lookup` kancasında
 *    denetlenir. Önce çözümleyip sonra adla istek atmak DNS rebinding'e açıktır; burada denetlenen
 *    adres bağlanılan adresin kendisidir. Paket eklenmedi.
 *  - IP yazılmış adreslerde Node `lookup` çağırmaz; onlar istekten önce ayrıca denetlenir.
 *  - Her yönlendirme yeni bir hedeftir: aynı kurallar (https, port, iç ağ) yeniden uygulanır.
 *  - Port: yalnızca 443 (Metin, 5 Ara). Başka port yazılmış adres kaydedilebilir ama kontrolde `failed`.
 *  - Yanıt gövdesi okunmaz: başlıklar gelince soket kapatılır. Bağlantı havuzu kullanılmaz
 *    (`agent: false`), her istek kendi denetimli bağlantısını açar.
 */
import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import type { CheckedLinkType, LinkCheckStatus } from "./links-types";

/** B-15 / AGENTS.md: toplam süre (yönlendirmeler dahil) en fazla 10 sn. */
export const LINK_CHECK_TIMEOUT_MS = 10_000;

/** İzlenen en fazla yönlendirme (Metin, 5 Ara). Aşılırsa `failed`. */
export const LINK_CHECK_MAX_REDIRECTS = 3;

/** B-15: mağazalar otomatik isteklere 401/403 dönebilir; bu alan adlarında 401/403 `ok` sayılır. */
const STORE_HOSTS: Partial<Record<CheckedLinkType, string>> = {
  app_store: "apps.apple.com",
  play_store: "play.google.com",
};

/** Genel olmayan adres blokları (özel, loopback, link-local, CGNAT, belgeleme, multicast, ayrılmış). */
const BLOCKED = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  BLOCKED.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96], // NAT64: içinde IPv4 taşır
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 32], // Teredo
  ["2001:db8::", 32],
  ["2002::", 16], // 6to4: içinde IPv4 taşır
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const) {
  BLOCKED.addSubnet(network, prefix, "ipv6");
}

/** Genel internete ait olmayan adres mi? IPv4'e eşlenmiş IPv6 (::ffff:a.b.c.d) IPv4 kurallarıyla denetlenir. */
export function isBlockedAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "");
  const family = isIP(ip);
  if (family === 4) return BLOCKED.check(ip, "ipv4");
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
    if (mapped) return BLOCKED.check(mapped[1], "ipv4");
    return BLOCKED.check(ip, "ipv6");
  }
  return true; // IP değilse güvenli tarafta kal
}

export class BlockedAddressError extends Error {
  constructor() {
    super("İç ağ ya da genel olmayan adrese istek engellendi.");
    this.name = "BlockedAddressError";
  }
}

type DnsLookupAll = (
  hostname: string,
  options: { all: true; family?: number },
  callback: (error: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void,
) => void;

const defaultDnsLookup: DnsLookupAll = (hostname, options, callback) =>
  dnsLookup(hostname, options, callback);

/**
 * Bağlantı anında çözümlenen adresleri denetleyen `lookup`. Adreslerden biri bile genel değilse
 * istek kurulmaz (ad hem genel hem iç adrese çözümlenip birini seçtirme girişimi).
 */
export function createGuardedLookup(resolve: DnsLookupAll = defaultDnsLookup): LookupFunction {
  return (hostname, options, callback) => {
    const family = typeof options.family === "number" ? options.family : undefined;
    resolve(hostname, { all: true, family }, (error, addresses) => {
      if (error) return callback(error, "", 0);
      if (!addresses.length || addresses.some((a) => isBlockedAddress(a.address))) {
        return callback(new BlockedAddressError(), "", 0);
      }
      if (options.all) {
        // Node, `all: true` istediğinde dizi bekler; LookupFunction tipi bunu tek imzada ifade etmiyor.
        (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, addresses);
        return;
      }
      callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

/**
 * İstek atılabilir hedef mi? Yalnızca https, varsayılan port (443), kullanıcı bilgisi yok,
 * IP yazılmışsa genel adres olmalı (bu durumda Node `lookup` çağırmaz).
 */
export function isAllowedTarget(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  if (url.port !== "") return false; // https'te 443 normalize edilip boş olur
  if (url.username || url.password) return false;
  if (!url.hostname) return false;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isBlockedAddress(host)) return false;
  return true;
}

export type HopResponse = { status: number; location: string | null };

/** Tek istek: yalnızca durum kodu ve `Location` başlığı. Hata (DNS, TLS, engel, zaman aşımı) fırlatır. */
export type SendRequest = (
  url: URL,
  method: "HEAD" | "GET",
  signal: AbortSignal,
) => Promise<HopResponse>;

const guardedLookup = createGuardedLookup();

/** Varsayılan gönderici: `node:https`, denetimli `lookup`, gövde okunmaz. */
export const sendHttpsRequest: SendRequest = (url, method, signal) =>
  new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method,
        signal,
        agent: false,
        lookup: guardedLookup,
        headers: { "user-agent": "MarketplaceLinkCheck/1.0", accept: "*/*" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = typeof res.headers.location === "string" ? res.headers.location : null;
        res.destroy(); // gövde okunmaz
        resolve({ status, location });
      },
    );
    req.on("error", reject);
    req.end();
  });

/** B-15 başarı kuralı: son yanıt 2xx ise `ok`; 401/403 türe ve alan adına göre; diğer her şey `failed`. */
export function classifyFinalResponse(
  type: CheckedLinkType,
  finalUrl: URL,
  status: number,
): LinkCheckStatus {
  if (status >= 200 && status < 300) return "ok";
  if (status === 401 || status === 403) {
    const storeHost = STORE_HOSTS[type];
    return storeHost && finalUrl.hostname.toLowerCase() === storeHost ? "ok" : "failed";
  }
  return "failed";
}

const isRedirect = (status: number) => [301, 302, 303, 307, 308].includes(status);

/**
 * Bir bağlantıyı kontrol eder. Hiç fırlatmaz: her hata `failed`'dır (B-15: ayrı bir
 * "kontrol edilemedi" değeri yoktur).
 *  - HEAD; 405 dönerse aynı adrese bir kez GET
 *  - yönlendirme: en fazla LINK_CHECK_MAX_REDIRECTS, her hedef `isAllowedTarget`'ten geçer
 *  - toplam süre en fazla `timeoutMs`
 */
export async function checkLink(
  type: CheckedLinkType,
  rawUrl: string,
  send: SendRequest = sendHttpsRequest,
  timeoutMs: number = LINK_CHECK_TIMEOUT_MS,
): Promise<LinkCheckStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let url = new URL(rawUrl);
    for (let redirects = 0; ; redirects++) {
      if (!isAllowedTarget(url)) return "failed";

      let response = await send(url, "HEAD", controller.signal);
      if (response.status === 405) response = await send(url, "GET", controller.signal);

      if (isRedirect(response.status)) {
        if (!response.location || redirects >= LINK_CHECK_MAX_REDIRECTS) return "failed";
        url = new URL(response.location, url);
        continue;
      }
      return classifyFinalResponse(type, url, response.status);
    }
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}
