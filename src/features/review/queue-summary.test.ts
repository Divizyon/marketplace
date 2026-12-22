import { describe, expect, it } from "vitest";
import { summarize_queue, waiting_label } from "./queue-summary";

const NOW = new Date("2026-12-22T09:00:00Z");
const item = (productId: string, submittedAt: string) => ({
  productId,
  name: productId,
  submittedAt,
});

describe("waiting_label · Europe/Istanbul gün farkı", () => {
  it("bugün gelen ve günlerdir bekleyen", () => {
    expect(waiting_label("2026-12-22T06:00:00Z", NOW)).toBe("Bugün geldi");
    expect(waiting_label("2026-12-20T09:00:00Z", NOW)).toBe("2 gündür");
  });

  it("gün sınırı İstanbul gece yarısıdır (21:00 UTC)", () => {
    expect(waiting_label("2026-12-21T21:00:00Z", NOW)).toBe("Bugün geldi");
    expect(waiting_label("2026-12-21T20:59:00Z", NOW)).toBe("1 gündür");
  });
});

describe("summarize_queue", () => {
  it("boş kuyruk: satır, sayı ve nokta yok; düğme panele gider", () => {
    expect(summarize_queue([], NOW)).toMatchObject({
      sentence: "İnceleme bekleyen ürün yok.",
      detail: null,
      rows: [],
      desktop: { label: "İnceleme paneli", href: "/review" },
      mobile: { label: "İnceleme paneli", href: "/review", urgent: false },
      tag: null,
      pending: false,
    });
  });

  it("dolu kuyruk: sayı bütün kuyruktur, en uzun bekleyen önde en çok 3 satır", () => {
    const summary = summarize_queue(
      [
        item("a", "2026-12-18T09:00:00Z"),
        item("b", "2026-12-20T09:00:00Z"),
        item("c", "2026-12-21T09:00:00Z"),
        item("d", "2026-12-22T08:00:00Z"),
      ],
      NOW,
    );
    expect(summary.sentence).toBe("4 ürün inceleme bekliyor.");
    expect(summary.detail).toBe("En uzun bekleyenler önde.");
    expect(summary.rows.map((r) => [r.href, r.status, r.action])).toEqual([
      ["/review/a", "4 gündür", "İncele"],
      ["/review/b", "2 gündür", "İncele"],
      ["/review/c", "1 gündür", "İncele"],
    ]);
    expect(summary.mobile).toEqual({ label: "İncele", href: "/review", urgent: true });
    expect(summary.tag).toBe("4");
    expect(summary.pending).toBe(true);
  });
});
