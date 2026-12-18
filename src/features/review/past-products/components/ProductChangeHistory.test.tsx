// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ProductHistorySummary } from "../types";
import { ProductChangeHistory } from "./ProductChangeHistory";

afterEach(cleanup);

const HISTORY: ProductHistorySummary = {
  created_by: { actor_id: "u-1", actor_name: "Emine Küçcük", at: "2026-12-10T09:00:00Z" },
  last_edited_by: { actor_id: "u-2", actor_name: "Yankı Kılıç", at: "2026-12-13T12:00:00Z" },
  entries: [
    {
      id: 25,
      action: "product_updated",
      action_label: "Ürün alanları güncellendi",
      actor_id: "u-2",
      actor_name: "Yankı Kılıç",
      created_at: "2026-12-13T12:00:00Z",
      changes: [{ field: "name", field_label: "Ad", from: "Eski Ad", to: "Yeni Ad" }],
    },
  ],
};

describe("ProductChangeHistory (T-088)", () => {
  it("ekleyen, son düzenleyen ve alan bazında eski → yeni farkını salt okunur gösterir", () => {
    render(<ProductChangeHistory history={HISTORY} />);

    expect(screen.getByText("İşlem geçmişi")).toBeTruthy();
    expect(screen.getByText(/Emine Küçcük/)).toBeTruthy();
    expect(screen.getAllByText(/Yankı Kılıç/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Eski Ad → Yeni Ad/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("arşivleme satırında reason varsa düz metin olarak gösterir (T-087)", () => {
    const historyWithArchiveReason: ProductHistorySummary = {
      ...HISTORY,
      entries: [
        {
          id: 30,
          action: "archived",
          action_label: "Arşivlendi",
          actor_id: "u-2",
          actor_name: "Yankı Kılıç",
          created_at: "2026-12-15T12:00:00Z",
          changes: [],
          reason: "<b>Proje sona erdi</b> bu yüzden arşivlendi.",
        },
        ...HISTORY.entries,
      ],
    };

    render(<ProductChangeHistory history={historyWithArchiveReason} />);

    expect(screen.getByText(/<b>Proje sona erdi<\/b> bu yüzden arşivlendi\./)).toBeTruthy();
    expect(document.querySelector("b")).toBeNull();
  });
});
