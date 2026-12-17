import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StageData, StageProduct } from "../queries";
import type { StageStatus } from "../stage-sync";
import type { SelectionStatus } from "../types";
import {
  END_WARN_AFTER,
  IDLE_HIDE_MS,
  PUBLIC_CHECK_MS,
  PresentationStage,
  RETRY_MS,
} from "./PresentationStage";

const { start, save, end, push, public_status } = vi.hoisted(() => ({
  public_status: vi.fn(),
  start: vi.fn(),
  save: vi.fn(),
  end: vi.fn(),
  push: vi.fn(),
}));
vi.mock("../presentation-actions", () => ({
  save_presentation_start: start,
  save_presentation_state: save,
  save_presentation_end: end,
  get_public_status: public_status,
}));
vi.mock("next/navigation", async () => ({
  useRouter: () => ({ push }),
  unstable_isUnrecognizedActionError: (
    await vi.importActual<typeof import("next/dist/client/components/unrecognized-action-error")>(
      "next/dist/client/components/unrecognized-action-error",
    )
  ).unstable_isUnrecognizedActionError,
}));

const posted: unknown[] = [];
class FakeChannel {
  onmessage: ((event: MessageEvent) => void) | null = null;
  postMessage(message: unknown) {
    posted.push(message);
  }
  close() {}
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  vi.stubGlobal("BroadcastChannel", FakeChannel);
  // Giriş yapılmış oturum: çerez yoksa kayıt bileşeni tüm yerel kayıtları siler (T-107).
  document.cookie = "sb-test-auth-token=base64-x; path=/";
});

beforeEach(() => {
  posted.length = 0;
  localStorage.clear();
  public_status.mockReset().mockResolvedValue(null);
  start.mockReset().mockResolvedValue({
    ok: true,
    snapshot: { version: "v1", started_at: "2026-12-14T09:55:00.000Z", state: {} },
  });
  save.mockReset().mockResolvedValue({ ok: true, version: "v2" });
  end.mockReset().mockResolvedValue({ ok: true, version: "v3" });
  push.mockReset();
});

afterEach(() => vi.useRealTimers());

const LINK = {
  url: "https://m.test/s/HK2M3N4P",
  display: "m.test/s/HK2M3N4P",
  qr_svg: "<svg></svg>",
};

function product(n: number): StageProduct {
  return {
    product_id: `p${n}`,
    name: `Ürün ${n}`,
    summary: `Özet ${n}`,
    team_name: null,
    maturity: null,
    cover_url: null,
    link: LINK,
  };
}

function data(status: SelectionStatus = "published"): StageData {
  return {
    selection: {
      id: "s1",
      title: "Demo Day",
      description: "Açıklama",
      event_date: "2026-12-14",
      status,
      updated_by_name: null,
      updated_at: "2026-12-12T09:00:00.000Z",
    },
    deck: [product(1), product(2), product(3)],
    blocked_reason: null,
    presentation: {
      version: null,
      started_at: null,
      state: {
        selection_id: "s1",
        phase: "not_started",
        current_product_id: null,
        presented_product_ids: [],
        is_rehearsal: false,
        updated_at: "2026-12-12T09:00:00.000Z",
      },
    },
    selection_link: status === "published" ? LINK : null,
    viewer_id: "u1",
    covers_withheld: false,
  };
}

const visible = (label: string) => !screen.getByLabelText(label, { selector: "section" }).hidden;
const key = (k: string) => act(() => void fireEvent.keyDown(window, { key: k }));

describe("PresentationStage", () => {
  it("açılış ekranıyla başlar, ilerleme gösterilmez ve başlangıç sunucuya yazılır (AC-4.2.1-03)", async () => {
    render(<PresentationStage data={data()} />);
    expect(visible("Açılış")).toBe(true);
    expect(screen.getByRole("heading", { name: "Demo Day" })).toBeInTheDocument();
    expect(screen.queryByText(/\/ 3/)).not.toBeInTheDocument();
    await act(async () => {});
    expect(start).toHaveBeenCalledWith("s1", null);
    expect(save).toHaveBeenCalledWith("s1", "v1", "opening", null);
  });

  it("sağ ok, Page Down ve boşluk ileri; sol ok ve Page Up geri götürür (AC-4.2.2-01)", () => {
    render(<PresentationStage data={data()} />);
    key("ArrowRight");
    expect(visible("Ürün 1")).toBe(true);
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    key("PageDown");
    key(" ");
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    key("ArrowLeft");
    key("PageUp");
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
  });

  it("ilk üründen geri açılışa, son üründen ileri kapanışa; kapanışta ileri etkisiz (AC-4.2.2-02)", () => {
    render(<PresentationStage data={data()} />);
    key("ArrowRight");
    key("ArrowLeft");
    expect(visible("Açılış")).toBe(true);
    for (let i = 0; i < 4; i++) key("ArrowRight");
    expect(visible("Kapanış")).toBe(true);
    const before = posted.length;
    key("ArrowRight");
    expect(visible("Kapanış")).toBe(true);
    expect(posted.length).toBe(before);
    expect(screen.queryByText(/\/ 3/)).not.toBeInTheDocument();
  });

  it("sıra numarası yazılıp Enter ile ürüne atlanır (AC-4.2.2-03)", () => {
    render(<PresentationStage data={data()} />);
    key("2");
    expect(screen.getByText("Ürün 2 · Enter")).toBeInTheDocument();
    key("Enter");
    expect(visible("Ürün 2")).toBe(true);
    key("9");
    key("Enter");
    expect(visible("Ürün 2")).toBe(true);
  });

  it("L ile açılan listeden ürüne atlanır, liste Esc ile kapanır (AC-4.2.2-03)", () => {
    render(<PresentationStage data={data()} />);
    key("l");
    const list = screen.getByRole("dialog", { name: "Ürüne atla" });
    fireEvent.keyDown(list, { key: "Escape" });
    expect(list).not.toHaveAttribute("open");

    fireEvent.click(screen.getByRole("button", { name: "Ürüne atla (L)" }));
    expect(list).toHaveAttribute("open");
    fireEvent.click(within(list).getByRole("button", { name: "3. Ürün 3" }));
    expect(list).not.toHaveAttribute("open");
    expect(visible("Ürün 3")).toBe(true);
  });

  it("liste açıkken ok tuşları sahneyi değiştirmez", () => {
    render(<PresentationStage data={data()} />);
    key("l");
    key("ArrowRight");
    expect(visible("Açılış")).toBe(true);
  });

  it("fare hareketsiz kalınca imleç ve butonlar gizlenir, harekette görünür (AC-4.2.1-02)", () => {
    vi.useFakeTimers();
    render(<PresentationStage data={data()} />);
    const stage = screen.getByTestId("stage");
    expect(stage.className).not.toMatch(/idle/);
    act(() => void vi.advanceTimersByTime(IDLE_HIDE_MS));
    expect(stage.className).toMatch(/idle/);
    act(() => void fireEvent.mouseMove(window));
    expect(stage.className).not.toMatch(/idle/);
  });

  it("her geçişte aynı bilgisayardaki pencerelere durum gönderilir (AC-4.2.2-04)", () => {
    render(<PresentationStage data={data()} />);
    key("ArrowRight");
    expect(posted.at(-1)).toMatchObject({
      type: "state",
      state: { phase: "live", current_product_id: "p1" },
    });
  });

  it("sunucu yazımı başarısızsa sahne değişir, son durum yeniden denenir", async () => {
    vi.useFakeTimers();
    save.mockRejectedValueOnce(new Error("ağ yok")).mockResolvedValue({ ok: true, version: "v2" });
    render(<PresentationStage data={data()} />);
    key("ArrowRight");
    key("ArrowRight");
    expect(visible("Ürün 2")).toBe(true);
    await act(async () => void (await vi.advanceTimersByTimeAsync(RETRY_MS)));
    expect(save).toHaveBeenLastCalledWith("s1", "v1", "live", "p2");
  });

  it("Sunumu bitir bitişi yazar ve seçki detayına döner (AC-4.2.1-02)", async () => {
    render(<PresentationStage data={data()} />);
    await act(async () => {});
    await act(
      async () => void fireEvent.click(screen.getByRole("button", { name: "Sunumu bitir" })),
    );
    expect(end).toHaveBeenCalledWith("s1", "v2");
    expect(push).toHaveBeenCalledWith("/review/selections/s1");
  });

  it("kapanışta yayındaki seçkinin bağlantısı ve QR'ı, taslakta hiçbiri gösterilmez (AC-4.2.1-03)", () => {
    const { unmount } = render(<PresentationStage data={data("published")} />);
    for (let i = 0; i < 4; i++) key("ArrowRight");
    expect(screen.getByRole("img", { name: "Seçki sayfasının QR kodu" })).toBeInTheDocument();
    unmount();

    render(<PresentationStage data={data("draft")} />);
    for (let i = 0; i < 4; i++) key("ArrowRight");
    expect(visible("Kapanış")).toBe(true);
    expect(screen.queryByRole("img", { name: "Seçki sayfasının QR kodu" })).not.toBeInTheDocument();
  });

  it("sahnedeki ürünün QR'ı ve kısa bağlantısı görünür (AC-4.3.1-01)", () => {
    render(<PresentationStage data={data()} />);
    key("ArrowRight");
    const slide = screen.getByLabelText("Ürün 1", { selector: "section" });
    expect(
      within(slide).getByRole("img", { name: "Ürün 1 ürün sayfasının QR kodu" }),
    ).toBeInTheDocument();
    expect(within(slide).getByText("m.test/s/HK2M3N4P")).toBeInTheDocument();
  });

  it("sürüm değişmişse son durum güncel sürümle bir kez daha yazılır (koşullu yazım)", async () => {
    save
      .mockResolvedValueOnce({ ok: true, version: "v2" })
      .mockResolvedValueOnce({
        ok: false,
        reason: "stale",
        current: { version: "v9", state: { phase: "live" } },
      })
      .mockResolvedValue({ ok: true, version: "v10" });
    render(<PresentationStage data={data()} />);
    await act(async () => {});
    await act(async () => void key("ArrowRight"));
    await act(async () => {});
    expect(save.mock.calls.slice(1)).toEqual([
      ["s1", "v2", "live", "p1"],
      ["s1", "v9", "live", "p1"],
    ]);
    await act(async () => void key("ArrowRight"));
    expect(save).toHaveBeenLastCalledWith("s1", "v10", "live", "p2");
  });

  it("sunum başka yerde bitirildiyse (seçki kapatıldı) yazım durur, sahne bozulmaz", async () => {
    save.mockResolvedValueOnce({ ok: true, version: "v2" }).mockResolvedValue({
      ok: false,
      reason: "stale",
      current: { version: "v9", state: { phase: "ended" } },
    });
    render(<PresentationStage data={data()} />);
    await act(async () => {});
    await act(async () => void key("ArrowRight"));
    await act(async () => void key("ArrowRight"));
    expect(visible("Ürün 2")).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("ürün ekip adı, olgunluk rozeti ve özetle gösterilir (AC-4.2.3-01)", () => {
    const d = data();
    d.deck[0] = { ...d.deck[0], team_name: "Squad 01", maturity: "Beta" };
    render(<PresentationStage data={d} />);
    key("ArrowRight");
    const slide = screen.getByLabelText("Ürün 1", { selector: "section" });
    expect(within(slide).getByRole("heading", { name: "Ürün 1" })).toBeInTheDocument();
    expect(within(slide).getByText("Squad 01")).toBeInTheDocument();
    expect(within(slide).getByText("Beta")).toBeInTheDocument();
    expect(within(slide).getByText("Özet 1")).toBeInTheDocument();
  });

  it("kapak yoksa ya da yüklenemezse varsayılan görsel gösterilir (AC-4.2.3-04)", () => {
    const d = data();
    d.deck[0] = { ...d.deck[0], cover_url: "https://storage.test/kapak.webp" };
    const { container } = render(<PresentationStage data={d} />);
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getAllByTestId("stage-cover-placeholder")).toHaveLength(3);
  });

  it("etkinlik notu ne ekranda ne pencereler arası mesajda yer alır (AC-4.2.4-02)", () => {
    render(<PresentationStage data={data()} />);
    key("ArrowRight");
    expect(JSON.stringify(posted)).not.toContain("note");
    expect(JSON.stringify(data())).not.toContain("note");
  });
});

/** Sahnenin sunucu görünümüne yayınladığı son yazım durumu. */
function last_status() {
  const states = posted.filter((m) => (m as { type?: string }).type === "state");
  return (states.at(-1) as { status: StageStatus }).status;
}

describe("Sunum koruması (US-4.2.5)", () => {
  it("kapaklar inene kadar 'Sunum hazırlanıyor' gösterilir (AC-4.2.5-01)", async () => {
    let done!: (r: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((r) => (done = r))),
    );
    URL.createObjectURL = () => "blob:kapak";
    const d = data();
    d.deck[0] = { ...d.deck[0], cover_url: "https://storage.test/1" };
    render(<PresentationStage data={d} />);
    expect(screen.getByRole("status")).toHaveTextContent("Sunum hazırlanıyor");
    await act(async () => done(new Response(new Blob(["x"]))));
    expect(screen.queryByText("Sunum hazırlanıyor")).not.toBeInTheDocument();
    key("ArrowRight");
    expect(
      screen.getByLabelText("Ürün 1", { selector: "section" }).querySelector("img"),
    ).toHaveAttribute("src", "blob:kapak");
    vi.unstubAllGlobals();
    vi.stubGlobal("BroadcastChannel", FakeChannel);
  });

  it("internetsizken geçişler sürer, sunucuda çevrimdışı görünür; ağ gelince son durum yazılır (AC-4.2.5-01/03)", async () => {
    vi.useFakeTimers();
    render(<PresentationStage data={data()} />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    save.mockRejectedValue(new TypeError("Failed to fetch"));
    key("ArrowRight");
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    key("ArrowRight");
    expect(visible("Ürün 2")).toBe(true);
    expect(last_status().online).toBe(false);

    save.mockResolvedValue({ ok: true, version: "v5" });
    await act(async () => void (await vi.advanceTimersByTimeAsync(RETRY_MS)));
    expect(save).toHaveBeenLastCalledWith("s1", "v2", "live", "p2");
    expect(last_status().online).toBe(true);
  });

  it("yenilemede yerel kayıt DB sürümüne dayanıyorsa kaldığı yerden, bekleyen yazımla sürer (AC-4.2.5-02)", async () => {
    const d = data();
    d.presentation = { ...d.presentation, version: "v7" };
    localStorage.setItem(
      "presentation:u1:s1",
      JSON.stringify({
        saved_at: Date.now(),
        state: { ...d.presentation.state, phase: "live", current_product_id: "p2" },
        version: "v7",
        pending: { phase: "live", product_id: "p2" },
      }),
    );
    start.mockResolvedValue({ ok: true, snapshot: { version: "v7", started_at: null, state: {} } });
    render(<PresentationStage data={d} />);
    await act(async () => {});
    expect(visible("Ürün 2")).toBe(true);
    expect(save).toHaveBeenCalledWith("s1", "v7", "live", "p2");
  });

  it("internetsiz yenilemede sayfa kopyası eski sürümle gelir; daha yeni yerel kayıt kazanır (T-107)", async () => {
    const d = data();
    d.presentation = { ...d.presentation, version: "2026-12-14T10:00:00.000+00:00" };
    localStorage.setItem(
      "presentation:u1:s1",
      JSON.stringify({
        saved_at: Date.now(),
        state: { ...d.presentation.state, phase: "live", current_product_id: "p3" },
        version: "2026-12-14T10:05:00.000+00:00",
        pending: { phase: "live", product_id: "p3" },
      }),
    );
    start.mockResolvedValue({
      ok: true,
      snapshot: { version: "2026-12-14T10:05:00.000+00:00", started_at: null, state: {} },
    });
    render(<PresentationStage data={d} />);
    await act(async () => {});
    expect(visible("Ürün 3")).toBe(true);
    expect(save).toHaveBeenCalledWith("s1", "2026-12-14T10:05:00.000+00:00", "live", "p3");
  });

  it("başka kullanıcının yerel kaydı okunmaz ve silinir (T-107)", async () => {
    const d = data();
    d.presentation = { ...d.presentation, version: "v7" };
    localStorage.setItem(
      "presentation:u2:s1",
      JSON.stringify({
        saved_at: Date.now(),
        state: { ...d.presentation.state, phase: "live", current_product_id: "p2" },
        version: "v7",
        pending: null,
      }),
    );
    render(<PresentationStage data={d} />);
    await act(async () => {});
    expect(visible("Ürün 2")).toBe(false);
    expect(localStorage.getItem("presentation:u2:s1")).toBeNull();
  });

  it("çevrimdışı bitirilen sunum yeniden açılınca bekleyen bitiş yazılır, açılış ekranıyla yeni koşu başlar", async () => {
    const first = render(<PresentationStage data={data()} />);
    await act(async () => {});
    key("ArrowRight");
    await act(async () => {});
    end.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await act(
      async () => void fireEvent.click(screen.getByRole("button", { name: "Sunumu bitir" })),
    );
    first.unmount();
    end.mockClear();

    // Bitiş DB'ye hiç gitmedi: kayıt son yazılan geçişte (v2) canlı duruyor.
    const d = data();
    d.presentation = {
      ...d.presentation,
      version: "v2",
      state: { ...d.presentation.state, phase: "live", current_product_id: "p1" },
    };
    render(<PresentationStage data={d} />);
    await act(async () => {});
    expect(visible("Açılış")).toBe(true);
    expect(end).toHaveBeenCalledWith("s1", "v2");
    expect(JSON.parse(localStorage.getItem("presentation:u1:s1")!).state.phase).toBe("opening");
  });

  /** Yerel kayıt bitmiş, DB canlı (bitiş hiç gitmedi): açılışta önce bitiş yazılır. */
  function ended_locally() {
    const d = data();
    d.presentation = {
      ...d.presentation,
      version: "v7",
      state: { ...d.presentation.state, phase: "live", current_product_id: "p2" },
    };
    localStorage.setItem(
      "presentation:u1:s1",
      JSON.stringify({
        saved_at: Date.now(),
        state: { ...d.presentation.state, phase: "ended", current_product_id: null },
        version: "v7",
        pending: null,
      }),
    );
    return d;
  }

  it("yerel kayıt bitmiş, DB canlı (bitiş hiç gitmedi): önce bitiş, sonra yeni koşu", async () => {
    const d = ended_locally();
    start.mockResolvedValue({ ok: true, snapshot: { version: "v9", started_at: null, state: {} } });
    render(<PresentationStage data={d} />);
    await act(async () => {});
    expect(end).toHaveBeenCalledWith("s1", "v7");
    expect(start).toHaveBeenCalledWith("s1", "v3");
    expect(end.mock.invocationCallOrder[0]).toBeLessThan(start.mock.invocationCallOrder[0]);
    expect(visible("Açılış")).toBe(true);
    expect(save).toHaveBeenLastCalledWith("s1", "v9", "opening", null);
  });

  it(`önceki bitiş ${END_WARN_AFTER} kez üst üste yazılamazsa sunucu uyarılır, deneme sürer`, async () => {
    vi.useFakeTimers();
    end.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<PresentationStage data={ended_locally()} />);
    const warned = () => last_status().warnings.some((w) => w.includes("bitişi yazılamıyor"));
    await act(
      async () => void (await vi.advanceTimersByTimeAsync(RETRY_MS * (END_WARN_AFTER - 2))),
    );
    expect(end).toHaveBeenCalledTimes(END_WARN_AFTER - 1);
    expect(warned()).toBe(false);
    await act(async () => void (await vi.advanceTimersByTimeAsync(RETRY_MS)));
    expect(end).toHaveBeenCalledTimes(END_WARN_AFTER);
    expect(warned()).toBe(true);
    expect(start).not.toHaveBeenCalled();

    end.mockResolvedValue({ ok: true, version: "v8" });
    await act(async () => void (await vi.advanceTimersByTimeAsync(RETRY_MS)));
    expect(start).toHaveBeenCalledWith("s1", "v8");
    expect(last_status().warnings.filter((w) => w.includes("bitişi yazılamıyor"))).toHaveLength(1);
  });

  it("önceki bitiş kalıcı hatayla (42501, 22023) reddedilirse deneme durur, sunucu uyarılır", async () => {
    vi.useFakeTimers();
    end.mockResolvedValue({ ok: false, reason: "rejected" });
    render(<PresentationStage data={ended_locally()} />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(RETRY_MS * 5)));
    expect(end).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(last_status().warnings).toContainEqual(expect.stringContaining("bitişi reddedildi"));
    // AC-4.2.5-05: sahnede hata ya da boş ekran yok; açılış ekranı kalır, uyarı yalnızca sunucuda.
    expect(visible("Açılış")).toBe(true);
    expect(screen.getByRole("heading", { name: "Demo Day" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/reddedildi|kaydedilmiyor|kaydedilemedi/)).not.toBeInTheDocument();
  });

  it("bitiş çevrimdışı yazılamazsa sayfa açıkken ağ gelince yazılır", async () => {
    render(<PresentationStage data={data()} />);
    await act(async () => {});
    end.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await act(
      async () => void fireEvent.click(screen.getByRole("button", { name: "Sunumu bitir" })),
    );
    expect(end).toHaveBeenCalledTimes(1);
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(end).toHaveBeenCalledTimes(2);
    expect(end).toHaveBeenLastCalledWith("s1", "v2");
  });

  it("yerel kayıt bitmiş ama DB başka sürümdeyse DB kazanır, bitiş yazılmaz", async () => {
    const d = data();
    d.presentation = {
      ...d.presentation,
      version: "v9",
      state: { ...d.presentation.state, phase: "live", current_product_id: "p3" },
    };
    localStorage.setItem(
      "presentation:u1:s1",
      JSON.stringify({
        saved_at: Date.now(),
        state: { ...d.presentation.state, phase: "ended", current_product_id: null },
        version: "v7",
        pending: null,
      }),
    );
    render(<PresentationStage data={d} />);
    await act(async () => {});
    expect(end).not.toHaveBeenCalled();
    expect(visible("Ürün 3")).toBe(true);
  });

  it("yerel kayıt eski sürüme dayanıyorsa DB'deki durum geçerlidir", async () => {
    const d = data();
    d.presentation = {
      ...d.presentation,
      version: "v8",
      state: { ...d.presentation.state, phase: "live", current_product_id: "p3" },
    };
    localStorage.setItem(
      "presentation:u1:s1",
      JSON.stringify({
        saved_at: Date.now(),
        state: { ...d.presentation.state, current_product_id: "p1" },
        version: "v7",
        pending: null,
      }),
    );
    render(<PresentationStage data={d} />);
    await act(async () => {});
    expect(visible("Ürün 3")).toBe(true);
  });

  it("10 sn'de bir yayın durumu kontrol edilir; kalkan ürün atlanır, sunucu uyarılır (AC-4.2.5-04/05)", async () => {
    vi.useFakeTimers();
    public_status.mockResolvedValue({ p1: true, p2: false, p3: true });
    render(<PresentationStage data={data()} />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(PUBLIC_CHECK_MS)));
    expect(public_status).toHaveBeenCalledWith("s1");
    // Sunucu görünümü "Sıradaki"de aynı ürünü atlasın diye kalkanlar yayınlanır.
    expect(last_status().unavailable).toEqual(["p2"]);
    key("ArrowRight");
    key("ArrowRight");
    expect(visible("Ürün 3")).toBe(true);
    expect(last_status().warnings).toContain("Ürün 2 yayında olmadığı için atlandı");
    // Sahnede uyarı yok.
    expect(screen.queryByText(/atlandı|kaldırıldı/)).not.toBeInTheDocument();
  });

  it("sahnedeki ürün kalkarsa sahnede kalır, sunucu uyarılır", async () => {
    vi.useFakeTimers();
    render(<PresentationStage data={data()} />);
    key("ArrowRight");
    public_status.mockResolvedValue({ p1: false, p2: true, p3: true });
    await act(async () => void (await vi.advanceTimersByTimeAsync(PUBLIC_CHECK_MS)));
    expect(visible("Ürün 1")).toBe(true);
    expect(last_status().warnings.join()).toMatch(/Ürün 1 vitrinden kaldırıldı; sahnede kalıyor/);
    key("ArrowRight");
    key("ArrowLeft");
    expect(visible("Açılış")).toBe(true);
  });

  it("internetsizken yayın kontrolü yapılmaz", async () => {
    vi.useFakeTimers();
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<PresentationStage data={data()} />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(PUBLIC_CHECK_MS * 2)));
    expect(public_status).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("yazım 23514 product_not_public dönerse aynı atlama yolu çalışır", async () => {
    vi.useFakeTimers();
    save
      .mockResolvedValueOnce({ ok: true, version: "v2" })
      .mockResolvedValueOnce({ ok: false, reason: "product_not_public", product_id: "p2" })
      .mockResolvedValue({ ok: true, version: "v3" });
    render(<PresentationStage data={data()} />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    key("ArrowRight");
    key("ArrowRight");
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(last_status().warnings.join()).toMatch(/Ürün 2 vitrinden kaldırıldı/);
    // Ürün 2'de kalındı; geri gelip ileri gidince Ürün 2 atlanır.
    key("ArrowLeft");
    key("ArrowRight");
    expect(visible("Ürün 3")).toBe(true);
  });
});

describe("sayfa sunucudan farklı bir build'den: ör. deploy öncesi internetsiz kopya (T-107)", () => {
  const unrecognized = () => new UnrecognizedActionError('Server Action "x" was not found');
  const FLAG = "presentation-reload:s1";
  const stored = () => JSON.parse(localStorage.getItem("presentation:u1:s1")!);
  const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  async function stale_write() {
    vi.useFakeTimers();
    render(<PresentationStage data={data()} />);
    await tick(0);
    save.mockClear().mockRejectedValue(unrecognized());
    key("ArrowRight");
    await tick(RETRY_MS * 3);
  }

  it("eylem tanınmazsa tekrar denenmez, geçişler yerelde birikir, sayfa bir kez yenilenir", async () => {
    await stale_write();
    expect(save).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(FLAG)).toBe("1");
    key("ArrowRight");
    await tick(RETRY_MS * 3);
    expect(save).toHaveBeenCalledTimes(1);
    const { state, pending } = stored();
    expect(pending).toEqual({ phase: "live", product_id: state.current_product_id });
  });

  it("yenilemeden sonra da eski sayfa gelirse yeniden yenilenmez, sunucu görünümü uyarılır (döngü yok)", async () => {
    sessionStorage.setItem(FLAG, "1");
    vi.useFakeTimers();
    start.mockRejectedValue(unrecognized());
    render(<PresentationStage data={data()} />);
    await tick(RETRY_MS * 3);
    expect(start).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(FLAG)).toBe("1");
    expect(last_status().warnings).toContain(
      "Sayfa güncel değil; geçişler kaydedilmiyor. Sayfayı yenile.",
    );
  });

  it("yenilemeden sonra güncel sayfa yerel kaydı geri yükler, bekleyen yazımı yazar, korumayı kaldırır", async () => {
    sessionStorage.setItem(FLAG, "1");
    const d = data();
    d.presentation = { ...d.presentation, version: "v1" };
    localStorage.setItem(
      "presentation:u1:s1",
      JSON.stringify({
        saved_at: Date.now(),
        state: { ...d.presentation.state, phase: "live", current_product_id: "p2" },
        version: "v1",
        pending: { phase: "live", product_id: "p2" },
      }),
    );
    render(<PresentationStage data={d} />);
    await act(async () => {});
    expect(visible("Ürün 2")).toBe(true);
    expect(save).toHaveBeenCalledWith("s1", "v1", "live", "p2");
    expect(sessionStorage.getItem(FLAG)).toBeNull();
  });

  it("Sunumu bitir eylemi tanınmazsa sayfa yenilenmez, seçki detayına dönülür", async () => {
    render(<PresentationStage data={data()} />);
    await act(async () => {});
    end.mockRejectedValue(unrecognized());
    await act(
      async () => void fireEvent.click(screen.getByRole("button", { name: "Sunumu bitir" })),
    );
    expect(sessionStorage.getItem(FLAG)).toBeNull();
    expect(push).toHaveBeenCalledWith("/review/selections/s1");
    expect(stored().state.phase).toBe("ended");
  });

  it("internet yokken aynı hata gelse de yenilenmez, olağan tekrar sürer", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await stale_write();
    expect(save.mock.calls.length).toBeGreaterThan(1);
    expect(sessionStorage.getItem(FLAG)).toBeNull();
  });
});
