import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatDate } from "@/shared/format";
import type { ViewerProduct, ViewerView } from "../queries";
import { FETCH_TIMEOUT_MS, LiveSelection, MAX_BACKOFF_MS, POLL_INTERVAL_MS } from "./LiveSelection";
import { LiveSelectionView } from "./LiveSelectionView";

const product = (n: number): ViewerProduct => ({
  product_id: `p${n}`,
  name: `Ürün ${n}`,
  team_name: `Squad 0${n}`,
  cover_url: null,
  href: `/selections/s1/go/p${n}`,
});

const NOT_STARTED: ViewerView = {
  title: "Demo Day",
  event_date: "2026-12-14",
  phase: "not_started",
  current_product: null,
  products: [],
  remaining_count: 3,
};
const LIVE: ViewerView = {
  title: "Demo Day",
  event_date: "2026-12-14",
  phase: "live",
  current_product: product(2),
  products: [product(1), product(2)],
  remaining_count: 1,
};

describe("LiveSelectionView", () => {
  it("sunum başlamadan ürün listelenmez, sahnede sunum yok yazar (AC-4.3.2-02/03)", () => {
    render(<LiveSelectionView view={NOT_STARTED} reconnecting={false} />);
    expect(screen.getByRole("heading", { name: "Demo Day" })).toBeInTheDocument();
    expect(screen.getByText("Şu anda sahnede sunum yok")).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    expect(screen.queryByText(/ürün daha sunulacak/)).not.toBeInTheDocument();
  });

  it("sahnedeki ürünü ad, ekip ve ürün sayfası bağlantısıyla; sunulanları ve kalan sayısını gösterir", () => {
    render(<LiveSelectionView view={LIVE} reconnecting={false} />);
    const stage = screen.getByRole("region", { name: "Şu an sahnede" });
    expect(stage).toHaveTextContent("Ürün 2");
    expect(stage).toHaveTextContent("Squad 02");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("1 ürün daha sunulacak")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "Ürün sayfasına git" });
    expect(links[0]).toHaveAttribute("href", "/selections/s1/go/p2");
    // Düz <a>: önden yükleme sayacı şişirmez; botlar izlemez.
    expect(links[0]).toHaveAttribute("rel", "nofollow");
  });

  it("bağlantı koptuğunda uyarı gösterir (AC-4.3.2-04)", () => {
    render(<LiveSelectionView view={LIVE} reconnecting />);
    expect(screen.getByRole("status")).toHaveTextContent("Bağlantı yeniden kuruluyor");
  });
});

describe("LiveSelection yoklaması", () => {
  const fetch_mock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    fetch_mock.mockReset();
    vi.stubGlobal("fetch", fetch_mock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const tick = () => act(async () => void (await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS)));
  const setup = () =>
    render(<LiveSelection selection_id="s1" initial={{ version: '"v1"', view: NOT_STARTED }} />);

  it("2 sn'de bir sürümle sorar; 304'te ekran değişmez, yeni durumda sayfa yenilenmeden güncellenir", async () => {
    fetch_mock
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockResolvedValueOnce(
        Response.json({ kind: "found", view: LIVE }, { headers: { ETag: '"v2"' } }),
      )
      .mockResolvedValue(new Response(null, { status: 304 }));
    setup();

    await tick();
    expect(fetch_mock).toHaveBeenLastCalledWith("/selections/s1/state", {
      cache: "no-store",
      headers: { "If-None-Match": '"v1"' },
      signal: expect.any(AbortSignal),
    });
    expect(screen.getByText("Şu anda sahnede sunum yok")).toBeInTheDocument();

    await tick();
    expect(screen.getByRole("region", { name: "Şu an sahnede" })).toHaveTextContent("Ürün 2");

    await tick();
    expect(fetch_mock.mock.calls.at(-1)?.[1]).toMatchObject({
      headers: { "If-None-Match": '"v2"' },
    });
  });

  it("Yayında seçkide düzenlenen başlık ve tarih sayfa yenilenmeden yansır (AC-4.1.3-04)", async () => {
    const edited: ViewerView = {
      ...NOT_STARTED,
      title: "Demo Day · Final",
      event_date: "2026-12-20",
    };
    fetch_mock
      .mockResolvedValueOnce(
        Response.json({ kind: "found", view: edited }, { headers: { ETag: '"v2"' } }),
      )
      .mockResolvedValue(new Response(null, { status: 304 }));
    setup();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Demo Day");

    await tick();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Demo Day · Final");
    expect(screen.queryByText(formatDate("2026-12-14"))).not.toBeInTheDocument();
    expect(screen.getByText(formatDate("2026-12-20"))).toBeInTheDocument();
  });

  it("bağlantı koparsa uyarı gösterir, gelince güncel duruma eşitlenir", async () => {
    fetch_mock
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(
        Response.json({ kind: "found", view: LIVE }, { headers: { ETag: '"v2"' } }),
      );
    setup();

    await tick();
    expect(screen.getByRole("status")).toHaveTextContent("Bağlantı yeniden kuruluyor");

    await act(async () => void (await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 2)));
    expect(screen.queryByText("Bağlantı yeniden kuruluyor")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Şu an sahnede" })).toHaveTextContent("Ürün 2");
  });

  it("uzun kopuştan sonra ağ gelince en geç 5 sn'de eşitlenir (AC-4.2.5-03)", async () => {
    expect(MAX_BACKOFF_MS).toBeLessThanOrEqual(5000);
    fetch_mock.mockRejectedValue(new TypeError("Failed to fetch"));
    setup();
    // Bir dakika internetsiz: bekleme tavana oturur.
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    expect(screen.getByRole("status")).toHaveTextContent("Bağlantı yeniden kuruluyor");

    fetch_mock.mockResolvedValue(
      Response.json({ kind: "found", view: LIVE }, { headers: { ETag: '"v2"' } }),
    );
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(screen.getByRole("region", { name: "Şu an sahnede" })).toHaveTextContent("Ürün 2");
  });

  // Tarayıcının AbortSignal.timeout'u sahte saate bağlı değil: aynı davranış sahte saatle.
  const fake_timeout = () =>
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("zaman aşımı", "TimeoutError")), ms);
      return controller.signal;
    });
  // Asılı bağlantı: yanıt hiç gelmez, yalnızca zaman aşımıyla düşer.
  const hang = (_url: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) =>
      init.signal?.addEventListener("abort", () => reject(init.signal?.reason)),
    );

  it("yanıt gelmeyen istek zaman aşımında kesilir, hata sayılır; sonraki yoklamada eşitlenir", async () => {
    const timeout = fake_timeout();
    fetch_mock
      .mockImplementationOnce(hang)
      .mockResolvedValue(
        Response.json({ kind: "found", view: LIVE }, { headers: { ETag: '"v2"' } }),
      );
    setup();
    await tick();
    expect(timeout).toHaveBeenCalledWith(FETCH_TIMEOUT_MS);
    await act(async () => void (await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS)));
    expect(screen.getByRole("status")).toHaveTextContent("Bağlantı yeniden kuruluyor");

    await act(async () => void (await vi.advanceTimersByTimeAsync(MAX_BACKOFF_MS)));
    expect(screen.getByRole("region", { name: "Şu an sahnede" })).toHaveTextContent("Ürün 2");
    timeout.mockRestore();
  });

  it("en kötü durum: ağ geldiği anda başlayan istek de asılı kalsa 5 sn'de eşitlenir (AC-4.2.5-03)", async () => {
    const worst = FETCH_TIMEOUT_MS + MAX_BACKOFF_MS;
    expect(worst).toBeLessThanOrEqual(5000);
    const timeout = fake_timeout();
    fetch_mock.mockImplementation(hang);
    setup();
    // Her istek asılı kalır: döngü (zaman aşımı + bekleme). Tam yeni bir isteğin başladığı ana gel.
    await act(async () => void (await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS + 10 * worst)));
    const calls = fetch_mock.mock.calls.length;
    expect(calls).toBe(11);
    expect(screen.getByRole("status")).toHaveTextContent("Bağlantı yeniden kuruluyor");

    // Ağ şimdi geldi ama az önce başlayan istek asılı: kesilmesini ve beklemeyi bekler.
    fetch_mock.mockResolvedValue(
      Response.json({ kind: "found", view: LIVE }, { headers: { ETag: '"v2"' } }),
    );
    await act(async () => void (await vi.advanceTimersByTimeAsync(worst - 1)));
    expect(screen.getByText("Şu anda sahnede sunum yok")).toBeInTheDocument();
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));
    expect(screen.getByRole("region", { name: "Şu an sahnede" })).toHaveTextContent("Ürün 2");
    timeout.mockRestore();
  });

  it("seçki izlenirken kapanırsa erişime kapalı ekranına geçer ve yoklamayı bırakır", async () => {
    fetch_mock.mockResolvedValue(Response.json({ kind: "unavailable" }));
    setup();
    await tick();
    expect(
      screen.getByRole("heading", { name: "Bu seçki şu anda erişime kapalı" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Vitrine git" })).toHaveAttribute("href", "/");
    const calls = fetch_mock.mock.calls.length;
    await tick();
    expect(fetch_mock.mock.calls.length).toBe(calls);
  });
});
