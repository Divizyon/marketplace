import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StageData, StageProduct } from "../queries";
import type { SelectionStatus } from "../types";
import { IDLE_HIDE_MS, PresentationStage, RETRY_MS } from "./PresentationStage";

const { save, push } = vi.hoisted(() => ({ save: vi.fn(), push: vi.fn() }));
vi.mock("../presentation-actions", () => ({ save_presentation_state: save }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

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
});

beforeEach(() => {
  posted.length = 0;
  save.mockReset().mockResolvedValue({ ok: true });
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
    position: n,
    note: null,
    short_code: `HK2M3N${n}P`,
    name: `Ürün ${n}`,
    slug: `urun-${n}`,
    summary: `Özet ${n}`,
    team_name: null,
    cover_path: null,
    is_public: true,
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
      short_code: "AB2CD3EF",
      updated_at: "2026-12-12T09:00:00.000Z",
    },
    deck: [product(1), product(2), product(3)],
    blocked_reason: null,
    state: {
      selection_id: "s1",
      phase: "not_started",
      current_product_id: null,
      presented_product_ids: [],
      is_rehearsal: false,
      updated_at: "2026-12-12T09:00:00.000Z",
    },
    selection_link: status === "published" ? LINK : null,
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
    expect(save).toHaveBeenCalledWith("s1", { phase: "opening", current_product_id: null });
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
    expect(posted.at(-1)).toMatchObject({ phase: "live", current_product_id: "p1" });
  });

  it("sunucu yazımı başarısızsa sahne değişir, son durum yeniden denenir", async () => {
    vi.useFakeTimers();
    save.mockRejectedValueOnce(new Error("ağ yok")).mockResolvedValue({ ok: true });
    render(<PresentationStage data={data()} />);
    key("ArrowRight");
    key("ArrowRight");
    expect(visible("Ürün 2")).toBe(true);
    await act(async () => void (await vi.advanceTimersByTimeAsync(RETRY_MS)));
    expect(save).toHaveBeenLastCalledWith("s1", { phase: "live", current_product_id: "p2" });
  });

  it("Sunumu bitir bitişi yazar ve seçki detayına döner (AC-4.2.1-02)", async () => {
    render(<PresentationStage data={data()} />);
    await act(
      async () => void fireEvent.click(screen.getByRole("button", { name: "Sunumu bitir" })),
    );
    expect(save).toHaveBeenCalledWith("s1", { phase: "ended", current_product_id: null });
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
});
