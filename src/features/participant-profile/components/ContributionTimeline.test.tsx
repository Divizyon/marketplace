// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import badge from "@/shared/ui/badge.module.css";
import { describe, expect, it } from "vitest";
import type { TimelineGroup, TimelineNode } from "../timeline";
import {
  ContributionTimeline,
  EMPTY_TIMELINE_TEXT,
  ESTIMATED_TEXT,
  NO_PERIOD_LABEL,
} from "./ContributionTimeline";

// Sentetik veri.
function node(id: string, overrides: Partial<TimelineNode> = {}): TimelineNode {
  return {
    product_id: id,
    slug: `urun-${id}`,
    name: `Ürün ${id}`,
    role_label: "Frontend",
    archived: false,
    first_published_at: "2026-03-01T09:00:00Z",
    maturity_steps: [],
    role_changes: [],
    ...overrides,
  };
}

const GROUPS: TimelineGroup[] = [
  {
    key: "2026-02-01|2026 Bahar",
    period: { name: "2026 Bahar", starts_on: "2026-02-01", ends_on: "2026-06-30" },
    nodes: [
      node("a", {
        maturity_steps: [
          { maturity: "demo", occurred_at: "2026-02-10T09:00:00Z", is_estimated: true },
          { maturity: "beta", occurred_at: "2026-04-01T09:00:00Z", is_estimated: false },
        ],
        role_changes: [{ from: "Tasarım", to: "Frontend", occurred_at: "2026-03-10T09:00:00Z" }],
      }),
    ],
  },
  {
    key: "no-period",
    period: null,
    nodes: [node("x", { first_published_at: null, archived: true, role_label: null })],
  },
];

describe("ContributionTimeline (T-112 · AC-7.1.2)", () => {
  it("dönemleri sırayla, dönemsiz grubu 'Dönem belirtilmemiş' başlığıyla gösterir", () => {
    render(<ContributionTimeline groups={GROUPS} />);
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "2026 Bahar",
      NO_PERIOD_LABEL,
    ]);
  });

  it("düğümde ürün bağlantısı, rol, ilk yayın ve rol değişimi etiketi", () => {
    render(<ContributionTimeline groups={GROUPS} />);
    const card = screen.getByRole("link", { name: "Ürün a" }).closest("article") as HTMLElement;
    expect(within(card).getByRole("link", { name: "Ürün a" })).toHaveAttribute(
      "href",
      "/showcase/urun-a",
    );
    expect(within(card).getByText("Rolü:", { exact: false })).toBeInTheDocument();
    // Rol değişimi normal rozettir; amber dolgu yok (tasarımcı kararı 17 Ara · Okunabilirlik).
    const role_change = within(card).getByText(/Tasarım → Frontend/);
    expect(role_change).toHaveClass(badge.badge);
    expect(role_change).not.toHaveClass(badge.accent);
    expect(within(card).getByText(/İlk yayın:/)).toHaveTextContent("İlk yayın: 1 Mar 2026");
  });

  it("olgunluk ilerlemesini sırayla gösterir; tahmini başlangıç metinle işaretlidir", () => {
    render(<ContributionTimeline groups={GROUPS} />);
    const steps = within(screen.getByRole("list", { name: "Olgunluk ilerlemesi" })).getAllByRole(
      "listitem",
    );
    expect(steps).toHaveLength(2);
    expect(steps[0]).toHaveTextContent("Demo");
    expect(steps[0]).toHaveTextContent(`(${ESTIMATED_TEXT})`);
    expect(steps[1]).toHaveTextContent("Beta");
    expect(steps[1]).not.toHaveTextContent(ESTIMATED_TEXT);
  });

  it("arşivdeki ürün 'Arşiv' rozetiyle; ilk yayını yoksa tarih satırı yok", () => {
    render(<ContributionTimeline groups={GROUPS} />);
    const card = screen.getByRole("link", { name: "Ürün x" }).closest("article") as HTMLElement;
    expect(within(card).getByText("Arşiv")).toBeInTheDocument();
    expect(within(card).queryByText(/İlk yayın:/)).not.toBeInTheDocument();
  });

  it("grup yoksa boş durum metni", () => {
    render(<ContributionTimeline groups={[]} />);
    expect(screen.getByText(EMPTY_TIMELINE_TEXT)).toBeInTheDocument();
  });
});
