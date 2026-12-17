import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeBroadcastChannel } from "../__fixtures__/broadcast";
import type { StageData } from "../queries";
import type { PresenterData } from "../queries";
import type { StageMessage, StageStatus } from "../stage-sync";
import type { PresentationState } from "../types";
import { PresentationStage } from "./PresentationStage";
import {
  NO_NOTE,
  OFFLINE,
  PresenterView,
  STAGE_CLOSED,
  STAGE_TIMEOUT_MS,
  format_elapsed,
} from "./PresenterView";

const { start, save, end } = vi.hoisted(() => ({ start: vi.fn(), save: vi.fn(), end: vi.fn() }));
vi.mock("../presentation-actions", () => ({
  save_presentation_start: start,
  save_presentation_state: save,
  save_presentation_end: end,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const STARTED = "2026-12-14T10:00:00.000Z";

function state(overrides: Partial<PresentationState> = {}): PresentationState {
  return {
    selection_id: "s1",
    phase: "opening",
    current_product_id: null,
    presented_product_ids: [],
    is_rehearsal: false,
    updated_at: STARTED,
    ...overrides,
  };
}

function presenter_data(overrides: Partial<PresenterData> = {}): PresenterData {
  return {
    selection: { id: "s1", title: "Demo Day", status: "published" },
    deck: [
      { product_id: "p1", name: "Ürün 1", note: "Telefonu hazır tut." },
      { product_id: "p2", name: "Ürün 2", note: null },
      { product_id: "p3", name: "Ürün 3", note: "  " },
    ],
    excluded: [],
    presentation: { state: state(), version: "v1", started_at: STARTED },
    viewer_id: "u1",
    ...overrides,
  };
}

const stage_data = (): StageData => ({
  selection: {
    id: "s1",
    title: "Demo Day",
    description: null,
    event_date: "2026-12-14",
    status: "published",
    updated_by_name: null,
    updated_at: STARTED,
  },
  deck: [1, 2, 3].map((n) => ({
    product_id: `p${n}`,
    name: `Ürün ${n}`,
    summary: null,
    team_name: null,
    maturity: null,
    cover_url: null,
    link: null,
  })),
  blocked_reason: null,
  presentation: { state: state(), version: "v1", started_at: STARTED },
  selection_link: null,
  viewer_id: "u1",
  covers_withheld: false,
});

/** Sahne penceresinin yayını (sunucu görünümünü tek başına sınamak için). */
function stage_says(s: PresentationState, status: Partial<StageStatus> = {}) {
  const bc = new FakeBroadcastChannel("presentation:s1");
  bc.postMessage({
    type: "state",
    state: s,
    status: {
      online: true,
      pending: false,
      started_at: STARTED,
      warnings: [],
      unavailable: [],
      ...status,
    },
  } satisfies StageMessage);
  bc.close();
}

const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-14T10:12:05.000Z") });
  FakeBroadcastChannel.reset();
  vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
  start.mockReset().mockResolvedValue({
    ok: true,
    snapshot: { version: "v1", started_at: STARTED, state: state() },
  });
  save.mockReset().mockResolvedValue({ ok: true, version: "v2" });
  end.mockReset().mockResolvedValue({ ok: true, version: "v3" });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PresenterView (US-4.2.4)", () => {
  it("o anki ürünün adı ve notu, sıradaki ürün, ilerleme ve geçen süre (AC-4.2.4-02)", async () => {
    render(<PresenterView data={presenter_data()} />);
    stage_says(state({ phase: "live", current_product_id: "p1", presented_product_ids: ["p1"] }));
    await flush();

    const current = screen.getByRole("region", { name: "Şu an sahnede" });
    expect(current).toHaveTextContent("Ürün 1");
    expect(screen.getByTestId("presenter-note")).toHaveTextContent("Telefonu hazır tut.");
    expect(screen.getByRole("region", { name: "Sıradaki" })).toHaveTextContent("Ürün 2");
    expect(screen.getByTestId("presenter-progress")).toHaveTextContent("1 / 3");
    expect(screen.getByTestId("presenter-elapsed")).toHaveTextContent("12:05");
  });

  it("not yoksa ya da boşsa 'Bu ürün için not yok'", async () => {
    render(<PresenterView data={presenter_data()} />);
    stage_says(state({ phase: "live", current_product_id: "p2" }));
    await flush();
    expect(screen.getByTestId("presenter-note")).toHaveTextContent(NO_NOTE);
    stage_says(state({ phase: "live", current_product_id: "p3" }));
    await flush();
    expect(screen.getByTestId("presenter-note")).toHaveTextContent(NO_NOTE);
    expect(screen.getByRole("region", { name: "Sıradaki" })).toHaveTextContent("Kapanış");
  });

  it("'Sıradaki' sahnenin atlayacağı (yayından kalkmış) ürünü göstermez", async () => {
    render(<PresenterView data={presenter_data()} />);
    stage_says(state({ phase: "live", current_product_id: "p1" }), { unavailable: ["p2"] });
    await flush();
    expect(screen.getByRole("region", { name: "Sıradaki" })).toHaveTextContent("Ürün 3");
    stage_says(state({ phase: "live", current_product_id: "p1" }), { unavailable: ["p2", "p3"] });
    await flush();
    expect(screen.getByRole("region", { name: "Sıradaki" })).toHaveTextContent("Kapanış");
  });

  it("taslak seçkide prova uyarısı gösterilir (AC-4.2.1-04)", () => {
    render(
      <PresenterView
        data={presenter_data({
          presentation: {
            state: state({ is_rehearsal: true }),
            version: "v1",
            started_at: STARTED,
          },
        })}
      />,
    );
    expect(
      screen.getByText("Seçki yayında değil; seçki bağlantısı izleyicilere kapalı"),
    ).toBeInTheDocument();
  });

  it("çevrimdışı göstergesi ve sahnenin uyarıları burada görünür (AC-4.2.5-01)", async () => {
    render(<PresenterView data={presenter_data()} />);
    stage_says(state(), { online: false, warnings: ["Ürün 2 yayında olmadığı için atlandı"] });
    await flush();
    expect(screen.getByText(OFFLINE)).toBeInTheDocument();
    expect(screen.getByText("Ürün 2 yayında olmadığı için atlandı")).toBeInTheDocument();
  });

  it("sunuma alınmayan ürünler listelenir (AC-4.2.5-04)", () => {
    render(<PresenterView data={presenter_data({ excluded: ["Ürün 4"] })} />);
    const section = screen.getByRole("region", {
      name: "Yayında olmadığı için sunuma alınmayanlar",
    });
    expect(within(section).getByText("Ürün 4")).toBeInTheDocument();
  });

  it("sahne açık değilse uyarır ve komutlar kapalıdır", async () => {
    render(<PresenterView data={presenter_data()} />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(STAGE_TIMEOUT_MS)));
    expect(screen.getByText(STAGE_CLOSED)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sonraki" })).toBeDisabled();
  });
});

describe("Sahne ↔ sunucu görünümü (AC-4.2.4-03)", () => {
  it("ileri, geri ve atlama sunucu görünümünden yapılır; iki ekran 1 sn içinde aynı ürünü gösterir", async () => {
    render(<PresentationStage data={stage_data()} />);
    const p = within(render(<PresenterView data={presenter_data()} />).container);
    await flush();
    await flush();

    fireEvent.click(p.getByRole("button", { name: "Sonraki" }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(screen.getByLabelText("Ürün 1", { selector: "section" }).hidden).toBe(false);
    expect(p.getByRole("region", { name: "Şu an sahnede" })).toHaveTextContent("Ürün 1");

    fireEvent.click(p.getByRole("button", { name: "3. Ürün 3" }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(screen.getByLabelText("Ürün 3", { selector: "section" }).hidden).toBe(false);
    expect(p.getByRole("region", { name: "Şu an sahnede" })).toHaveTextContent("Ürün 3");

    fireEvent.click(p.getByRole("button", { name: "Önceki" }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(screen.getByLabelText("Ürün 2", { selector: "section" }).hidden).toBe(false);
    // Yazım yalnızca sahneden gider.
    expect(save).toHaveBeenLastCalledWith("s1", "v2", "live", "p2");
  });

  it("pencereler arası mesajlarda etkinlik notu yok", async () => {
    render(<PresentationStage data={stage_data()} />);
    const p = within(render(<PresenterView data={presenter_data()} />).container);
    await flush();
    fireEvent.click(p.getByRole("button", { name: "Sonraki" }));
    await flush();
    expect(FakeBroadcastChannel.sent.length).toBeGreaterThan(0);
    for (const { message } of FakeBroadcastChannel.sent) {
      expect(JSON.stringify(message)).not.toMatch(/note|Telefonu hazır tut/);
    }
  });

  it("sunucu görünümü kapanırsa sahne kesintisiz devam eder", async () => {
    render(<PresentationStage data={stage_data()} />);
    const presenter = render(<PresenterView data={presenter_data()} />);
    await flush();
    presenter.unmount();
    act(() => void fireEvent.keyDown(window, { key: "ArrowRight" }));
    await flush();
    expect(screen.getByLabelText("Ürün 1", { selector: "section" }).hidden).toBe(false);
    expect(save).toHaveBeenLastCalledWith("s1", expect.any(String), "live", "p1");
  });
});

describe("Sunucu Görünümünü Aç (AC-4.2.4-01)", () => {
  it("açılışta kontrollerde görünür; ayrı pencerede sunucu görünümünü açar", () => {
    const open = vi.fn(() => ({}) as Window);
    vi.stubGlobal("open", open);
    render(<PresentationStage data={stage_data()} />);
    fireEvent.click(screen.getByRole("button", { name: "Sunucu Görünümünü Aç" }));
    expect(open).toHaveBeenCalledWith("/review/selections/s1/presenter", "presenter:s1", "popup");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("açılır pencere engellenirse kontrollerde uyarı çıkar", () => {
    vi.stubGlobal(
      "open",
      vi.fn(() => null),
    );
    render(<PresentationStage data={stage_data()} />);
    fireEvent.click(screen.getByRole("button", { name: "Sunucu Görünümünü Aç" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tarayıcı pencereyi engelledi, açılır pencerelere izin verin",
    );
  });
});

it("geçen süre biçimi", () => {
  expect(format_elapsed(65_000)).toBe("1:05");
  expect(format_elapsed(3_725_000)).toBe("1:02:05");
  expect(format_elapsed(-5)).toBe("0:00");
});
