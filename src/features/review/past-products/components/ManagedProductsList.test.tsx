import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ManagedProductRow } from "../types";
import { ManagedProductsList } from "./ManagedProductsList";

const row = (over: Partial<ManagedProductRow>): ManagedProductRow => ({
  id: "p-1",
  name: "Ürün",
  status: "unpublished",
  period_name: "QA Dönem 2026",
  team_name: "Takım",
  team_is_active: true,
  is_past_period: false,
  updated_at: "2026-12-21T10:00:00Z",
  ...over,
});

describe("ManagedProductsList (T-173)", () => {
  it("geçmiş dönem işaretini ve pasif ekibi ayrı rozetlerle gösterir", () => {
    render(
      <ManagedProductsList
        products={[
          row({ id: "a", name: "Yalnız pasif", team_is_active: false }),
          row({ id: "b", name: "Geçmiş dönem", is_past_period: true }),
        ]}
      />,
    );
    const passive_only = screen.getByText("Yalnız pasif").closest("tr")!;
    expect(within(passive_only).getByText("Pasif")).toBeInTheDocument();
    expect(within(passive_only).queryByText("Geçmiş dönem")).toBeNull();

    const past_only = screen.getByText("Geçmiş dönem", { selector: "span span" }).closest("tr")!;
    expect(
      within(past_only).getByText("Geçmiş dönem", { selector: "span.badge, span[class*=badge]" }),
    ).toBeInTheDocument();
    expect(within(past_only).queryByText("Pasif")).toBeNull();
  });
});
