import { describe, expect, it } from "vitest";
import {
  build_deck,
  skipped_products,
  can_start,
  closing_info,
  current_slide,
  end_presentation,
  progress,
  rehearsal_warning,
  start_blocked_reason,
  start_presentation,
  step,
} from "./presentation";
import type { PresentationState, Selection, SelectionProduct, SelectionStatus } from "./types";

const NOW = "2026-12-14T10:00:00.000Z";

function product(n: number, position: number, is_public = true): SelectionProduct {
  return {
    product_id: `p${n}`,
    position,
    note: null,
    short_code: `HK2M3N${n}P`,
    name: `Ürün ${n}`,
    slug: `urun-${n}`,
    summary: "",
    team_name: null,
    cover_path: null,
    is_public,
  };
}

function selection(status: SelectionStatus): Selection {
  return {
    id: "s1",
    title: "Demo Day",
    description: null,
    event_date: "2026-12-14",
    status,
    short_code: "AB2CD3EF",
    updated_at: NOW,
  };
}

// Sıra karışık verilir; p3 vitrinde değil.
const PRODUCTS = [product(2, 2), product(1, 1), product(3, 3, false), product(4, 4)];
const DECK = build_deck(PRODUCTS);

function state(patch: Partial<PresentationState> = {}): PresentationState {
  return {
    selection_id: "s1",
    phase: "opening",
    current_product_id: null,
    presented_product_ids: [],
    is_rehearsal: false,
    updated_at: NOW,
    ...patch,
  };
}

describe("build_deck", () => {
  it("vitrinde olmayan ürünü atar, position sırasına dizer", () => {
    expect(DECK.map((p) => p.product_id)).toEqual(["p1", "p2", "p4"]);
  });
});

describe("can_start (AC-4.2.1-01)", () => {
  it.each([
    ["draft", true],
    ["published", true],
    ["closed", false],
    ["archived", false],
  ] as const)("%s seçki, ürünlü: %s", (status, expected) => {
    expect(can_start(selection(status), PRODUCTS)).toBe(expected);
  });

  it.each(["draft", "published"] as const)("%s seçki, ürünsüz: pasif", (status) => {
    expect(can_start(selection(status), [])).toBe(false);
    expect(can_start(selection(status), [product(9, 1, false)])).toBe(false);
  });

  it("pasif durumun nedenini verir", () => {
    expect(start_blocked_reason(selection("published"), PRODUCTS)).toBeNull();
    expect(start_blocked_reason(selection("closed"), PRODUCTS)).toMatch(/Kapalı ya da arşivdeki/);
    expect(start_blocked_reason(selection("draft"), [])).toMatch(/sunulacak/);
  });
});

describe("start_presentation ve end_presentation", () => {
  it("açılış ekranıyla başlar; taslak seçki provadır", () => {
    expect(start_presentation(selection("published"), NOW)).toMatchObject({
      phase: "opening",
      current_product_id: null,
      presented_product_ids: [],
      is_rehearsal: false,
    });
    expect(start_presentation(selection("draft"), NOW).is_rehearsal).toBe(true);
  });

  it("bitirince ended olur, sunulanlar korunur", () => {
    const ended = end_presentation(
      state({ phase: "live", current_product_id: "p1", presented_product_ids: ["p1"] }),
      NOW,
    );
    expect(ended).toMatchObject({
      phase: "ended",
      current_product_id: null,
      presented_product_ids: ["p1"],
    });
  });
});

describe("step (AC-4.2.2-01/02)", () => {
  it("açılıştan ileri ilk ürüne geçer ve onu sunulanlara ekler", () => {
    const next = step(state(), DECK, "next", NOW);
    expect(next).toMatchObject({
      phase: "live",
      current_product_id: "p1",
      presented_product_ids: ["p1"],
      updated_at: NOW,
    });
  });

  it("vitrinde olmayan ürünü atlar", () => {
    const next = step(state({ phase: "live", current_product_id: "p2" }), DECK, "next", NOW);
    expect(next.current_product_id).toBe("p4");
  });

  it("son üründen ileri kapanışa geçer", () => {
    const next = step(state({ phase: "live", current_product_id: "p4" }), DECK, "next", NOW);
    expect(next).toMatchObject({ phase: "closing", current_product_id: null });
  });

  it("kapanışta ileri etkisizdir, açılışta geri etkisizdir", () => {
    const closing = state({ phase: "closing" });
    const opening = state();
    expect(step(closing, DECK, "next", NOW)).toBe(closing);
    expect(step(opening, DECK, "prev", NOW)).toBe(opening);
  });

  it("ilk üründen geri açılışa, kapanıştan geri son ürüne döner", () => {
    expect(
      step(state({ phase: "live", current_product_id: "p1" }), DECK, "prev", NOW),
    ).toMatchObject({
      phase: "opening",
      current_product_id: null,
    });
    expect(step(state({ phase: "closing" }), DECK, "prev", NOW)).toMatchObject({
      phase: "live",
      current_product_id: "p4",
    });
  });

  it("sunulanları tekrarsız ve ilk sunulma sırasıyla tutar", () => {
    let s = state();
    for (const action of ["next", "next", "prev", "next", "next"] as const)
      s = step(s, DECK, action, NOW);
    expect(s.presented_product_ids).toEqual(["p1", "p2", "p4"]);
  });

  it("sıra numarasıyla (1'den) ürüne atlar (AC-4.2.2-03)", () => {
    expect(step(state(), DECK, { jump: 3 }, NOW)).toMatchObject({
      phase: "live",
      current_product_id: "p4",
    });
    expect(step(state({ phase: "closing" }), DECK, { jump: 1 }, NOW).current_product_id).toBe("p1");
  });

  it.each([0, 4, -1, 1.5, Number.NaN])("geçersiz atlama (%s) yok sayılır", (n) => {
    const s = state();
    expect(step(s, DECK, { jump: n }, NOW)).toBe(s);
  });

  it("aynı ürüne atlama durumu değiştirmez", () => {
    const s = state({ phase: "live", current_product_id: "p2", presented_product_ids: ["p2"] });
    expect(step(s, DECK, { jump: 2 }, NOW)).toBe(s);
  });

  it("sahnedeki ürün sunumdan çıkmışsa açılıştan devam eder", () => {
    const s = state({ phase: "live", current_product_id: "p3" });
    expect(current_slide(s, DECK)).toEqual({ kind: "opening" });
    expect(step(s, DECK, "next", NOW).current_product_id).toBe("p1");
  });
});

describe("progress (AC-4.2.2-05)", () => {
  it("üründe sıra ve sunuma dahil toplamı verir", () => {
    expect(
      progress(current_slide(state({ phase: "live", current_product_id: "p2" }), DECK), DECK),
    ).toEqual({
      current: 2,
      total: 3,
    });
  });

  it("açılış ve kapanışta gösterilmez", () => {
    expect(progress(current_slide(state(), DECK), DECK)).toBeNull();
    expect(progress(current_slide(state({ phase: "closing" }), DECK), DECK)).toBeNull();
  });
});

describe("closing_info ve rehearsal_warning (AC-4.2.1-03/04)", () => {
  it("yayındaki seçkide bağlantı ve QR gösterilir, taslakta gösterilmez", () => {
    expect(closing_info(selection("published")).show_link).toBe(true);
    expect(closing_info(selection("draft")).show_link).toBe(false);
  });

  it("yayındaki seçkinin kapanış metni bağlantıya yönlendirir", () => {
    expect(closing_info(selection("published")).text).toBe(
      "Demo Day sunumunu izlediğin için teşekkürler. Ürünlere telefonundan seçki bağlantısıyla ulaşabilirsin.",
    );
  });

  it("taslak seçkide bağlantı olmadığı için kapanış metni provanın bittiğini söyler", () => {
    expect(closing_info(selection("draft")).text).toBe(
      "Demo Day sunumunu izlediğin için teşekkürler. Prova sunumu sona erdi.",
    );
  });

  it("prova sunumunda sunucu uyarısı üretilir", () => {
    expect(rehearsal_warning(state({ is_rehearsal: true }))).toBe(
      "Seçki yayında değil; seçki bağlantısı izleyicilere kapalı",
    );
    expect(rehearsal_warning(state())).toBeNull();
  });
});

describe("yayından kalkan ürünü atlama (AC-4.2.5-04)", () => {
  const [a, b, c] = DECK.map((p) => p.product_id);
  const on = (id: string) => state({ phase: "live", current_product_id: id });

  it("ileri ve geri, yayında olmayan ürünü aynı yönde atlar ve atlananı bildirir", () => {
    const gone = new Set([b]);
    const forward = step(on(a), DECK, "next", NOW, gone);
    expect(forward.current_product_id).toBe(c);
    expect(skipped_products(on(a), forward, DECK, gone)).toEqual([b]);
    const back = step(on(c), DECK, "prev", NOW, gone);
    expect(back.current_product_id).toBe(a);
    expect(skipped_products(on(c), back, DECK, gone)).toEqual([b]);
  });

  it("sondaki ürün yoksa kapanışa, baştaki yoksa açılışa geçer", () => {
    expect(step(on(b), DECK, "next", NOW, new Set([c])).phase).toBe("closing");
    expect(step(on(b), DECK, "prev", NOW, new Set([a])).phase).toBe("opening");
  });

  it("yayında olmayan ürüne doğrudan atlama etkisizdir", () => {
    const current = on(a);
    expect(step(current, DECK, { jump: 2 }, NOW, new Set([b]))).toBe(current);
  });

  it("atlanan yoksa boş liste", () => {
    expect(skipped_products(on(a), on(b), DECK, new Set([c]))).toEqual([]);
  });
});
