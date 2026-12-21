import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PastDraftRow } from "../types";

vi.mock("../actions", () => ({
  deletePastDraftAction: vi.fn(),
  publishPastDraftAction: vi.fn(),
}));

const { PastDraftsTable } = await import("./PastDraftsTable");

const draft = {
  id: "d-1",
  name: "Taslak Ürün",
  period_name: "2025 Güz",
  team_name: "Takım",
  team_is_active: true,
  published_at: null,
  updated_at: "2026-12-21T10:00:00Z",
  checklist: { ready: false, missing: [{ field: "summary", label: "Özet" }] },
} as unknown as PastDraftRow;

describe("PastDraftsTable (T-173)", () => {
  it("dar ekran kartı için hücreler etiketlidir; ürün adı satır başlığıdır, işlemler görünür", () => {
    render(<PastDraftsTable drafts={[draft]} />);
    const tr = screen.getByText("Taslak Ürün").closest("tr")!;
    const labels = [...tr.querySelectorAll("td[data-label]")].map((td) =>
      td.getAttribute("data-label"),
    );
    expect(labels).toEqual(["Dönem", "Ekip", "Yayımlama durumu"]);
    expect(within(tr).getByRole("rowheader")).toHaveTextContent("Taslak Ürün");
    expect(within(tr).getByRole("link", { name: "Düzenle" })).toBeInTheDocument();
  });
});
