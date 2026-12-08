import type { LookupAddress } from "node:dns";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  BlockedAddressError,
  checkLink,
  classifyFinalResponse,
  createGuardedLookup,
  isAllowedTarget,
  isBlockedAddress,
  LINK_CHECK_MAX_REDIRECTS,
  sendHttpsRequest,
} = await import("./link-check");
type SendRequest = import("./link-check").SendRequest;

describe("isBlockedAddress (iç ağ engeli)", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254", // bulut metadata
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "[::1]",
    "localhost", // IP değil → güvenli tarafta engellenir
  ])("%s engellenir", (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each(["93.184.216.34", "8.8.8.8", "172.32.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])(
    "%s genel adrestir",
    (address) => {
      expect(isBlockedAddress(address)).toBe(false);
    },
  );
});

describe("isAllowedTarget", () => {
  it("yalnızca https, 443 ve genel adres", () => {
    expect(isAllowedTarget(new URL("https://demo.example.com/a"))).toBe(true);
    expect(isAllowedTarget(new URL("https://demo.example.com:443/a"))).toBe(true);
    expect(isAllowedTarget(new URL("http://demo.example.com"))).toBe(false);
    expect(isAllowedTarget(new URL("https://demo.example.com:8443"))).toBe(false);
    expect(isAllowedTarget(new URL("https://u:p@demo.example.com"))).toBe(false);
    expect(isAllowedTarget(new URL("https://127.0.0.1"))).toBe(false);
    expect(isAllowedTarget(new URL("https://[::1]"))).toBe(false);
    expect(isAllowedTarget(new URL("https://8.8.8.8"))).toBe(true);
  });
});

describe("classifyFinalResponse (B-15)", () => {
  const url = (s: string) => new URL(s);
  it("2xx ok; 404, 410, 5xx failed", () => {
    expect(classifyFinalResponse("live_demo", url("https://d.example.com"), 200)).toBe("ok");
    expect(classifyFinalResponse("live_demo", url("https://d.example.com"), 204)).toBe("ok");
    for (const status of [404, 410, 500, 503, 302]) {
      expect(classifyFinalResponse("live_demo", url("https://d.example.com"), status)).toBe(
        "failed",
      );
    }
  });

  it("401/403: demo failed, mağaza alan adında ok", () => {
    expect(classifyFinalResponse("live_demo", url("https://apps.apple.com/x"), 403)).toBe("failed");
    expect(classifyFinalResponse("app_store", url("https://apps.apple.com/x"), 403)).toBe("ok");
    expect(classifyFinalResponse("play_store", url("https://play.google.com/x"), 401)).toBe("ok");
    expect(classifyFinalResponse("app_store", url("https://play.google.com/x"), 403)).toBe(
      "failed",
    );
    expect(classifyFinalResponse("play_store", url("https://store.example.com/x"), 403)).toBe(
      "failed",
    );
  });
});

/** Adrese göre sırayla yanıt veren sahte gönderici; ağa çıkılmaz. */
function fakeSend(
  routes: Record<string, { status: number; location?: string } | Error>,
): SendRequest & { calls: string[] } {
  const calls: string[] = [];
  const send: SendRequest = async (url, method) => {
    calls.push(`${method} ${url.href}`);
    const route = routes[`${method} ${url.href}`] ?? routes[url.href];
    if (!route) throw new Error(`beklenmeyen istek: ${method} ${url.href}`);
    if (route instanceof Error) throw route;
    return { status: route.status, location: route.location ?? null };
  };
  return Object.assign(send, { calls });
}

describe("checkLink", () => {
  it("HEAD 200 → ok", async () => {
    const send = fakeSend({ "https://d.example.com/": { status: 200 } });
    await expect(checkLink("live_demo", "https://d.example.com/", send)).resolves.toBe("ok");
    expect(send.calls).toEqual(["HEAD https://d.example.com/"]);
  });

  it("HEAD 405 → bir kez GET", async () => {
    const send = fakeSend({
      "HEAD https://d.example.com/": { status: 405 },
      "GET https://d.example.com/": { status: 200 },
    });
    await expect(checkLink("live_demo", "https://d.example.com/", send)).resolves.toBe("ok");
    expect(send.calls).toEqual(["HEAD https://d.example.com/", "GET https://d.example.com/"]);
  });

  it("404 → failed", async () => {
    const send = fakeSend({ "https://d.example.com/": { status: 404 } });
    await expect(checkLink("live_demo", "https://d.example.com/", send)).resolves.toBe("failed");
  });

  it("göreli yönlendirmeyi izler ve son yanıta bakar", async () => {
    const send = fakeSend({
      "https://d.example.com/": { status: 301, location: "/app" },
      "https://d.example.com/app": { status: 302, location: "https://apps.apple.com/tr/app/x" },
      "https://apps.apple.com/tr/app/x": { status: 403 },
    });
    await expect(checkLink("app_store", "https://d.example.com/", send)).resolves.toBe("ok");
  });

  it(`en fazla ${LINK_CHECK_MAX_REDIRECTS} yönlendirme`, async () => {
    const routes: Record<string, { status: number; location?: string }> = {};
    for (let i = 0; i <= LINK_CHECK_MAX_REDIRECTS; i++) {
      routes[`https://d.example.com/${i}`] = {
        status: 302,
        location: `https://d.example.com/${i + 1}`,
      };
    }
    routes[`https://d.example.com/${LINK_CHECK_MAX_REDIRECTS}`] = { status: 200 };
    await expect(checkLink("live_demo", "https://d.example.com/0", fakeSend(routes))).resolves.toBe(
      "ok",
    );

    routes[`https://d.example.com/${LINK_CHECK_MAX_REDIRECTS}`] = {
      status: 302,
      location: "https://d.example.com/son",
    };
    routes["https://d.example.com/son"] = { status: 200 };
    await expect(checkLink("live_demo", "https://d.example.com/0", fakeSend(routes))).resolves.toBe(
      "failed",
    );
  });

  it.each([
    ["http'ye", "http://d.example.com/"],
    ["iç ağ IP'sine", "https://169.254.169.254/latest/meta-data"],
    ["başka porta", "https://d.example.com:8443/"],
  ])("%s yönlendirme istek atılmadan failed", async (_name, location) => {
    const send = fakeSend({ "https://d.example.com/": { status: 302, location } });
    await expect(checkLink("live_demo", "https://d.example.com/", send)).resolves.toBe("failed");
    expect(send.calls).toHaveLength(1);
  });

  it("Location'sız yönlendirme failed", async () => {
    const send = fakeSend({ "https://d.example.com/": { status: 302 } });
    await expect(checkLink("live_demo", "https://d.example.com/", send)).resolves.toBe("failed");
  });

  it("ağ hatası (DNS, TLS, engel) failed", async () => {
    const send = fakeSend({ "https://d.example.com/": new BlockedAddressError() });
    await expect(checkLink("live_demo", "https://d.example.com/", send)).resolves.toBe("failed");
  });

  it("zaman aşımında istek iptal edilir ve failed döner", async () => {
    let aborted = false;
    const hang: SendRequest = (_url, _method, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      });
    await expect(checkLink("live_demo", "https://d.example.com/", hang, 20)).resolves.toBe(
      "failed",
    );
    expect(aborted).toBe(true);
  });

  it("geçersiz adres failed", async () => {
    await expect(checkLink("live_demo", "nope", fakeSend({}))).resolves.toBe("failed");
  });
});

describe("createGuardedLookup (çözümlenen IP denetimi)", () => {
  const resolver =
    (addresses: LookupAddress[]) =>
    (
      _host: string,
      _options: { all: true; family?: number },
      callback: (error: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void,
    ) =>
      callback(null, addresses);

  function run(addresses: LookupAddress[], all: boolean) {
    return new Promise<{ error: Error | null; result: unknown }>((resolve) => {
      const lookup = createGuardedLookup(resolver(addresses));
      lookup("d.example.com", { all }, (error, address) =>
        resolve({ error: error as Error | null, result: address }),
      );
    });
  }

  it("genel adresleri geçirir", async () => {
    const addresses = [{ address: "93.184.216.34", family: 4 }];
    await expect(run(addresses, false)).resolves.toEqual({
      error: null,
      result: "93.184.216.34",
    });
    await expect(run(addresses, true)).resolves.toEqual({ error: null, result: addresses });
  });

  it("adreslerden biri iç ağdaysa engeller", async () => {
    const { error } = await run(
      [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ],
      true,
    );
    expect(error).toBeInstanceOf(BlockedAddressError);
  });

  it("gerçek gönderici localhost'a bağlanmaz", async () => {
    await expect(
      sendHttpsRequest(new URL("https://localhost/"), "HEAD", AbortSignal.timeout(5000)),
    ).rejects.toBeInstanceOf(BlockedAddressError);
  });
});
