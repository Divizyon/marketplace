// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PeriodOption } from "@/shared/periods/types";
import type { ReviewTeam } from "../types";
import { TeamTable } from "./TeamTable";

vi.mock("../actions", () => ({
  updateTeamAction: vi.fn(async () => ({ success: true })),
  deleteTeamAction: vi.fn(async () => ({ success: true })),
}));

afterEach(cleanup);

const PERIODS: PeriodOption[] = [
  {
    id: "p-1",
    name: "2024 Güz",
    starts_on: "2024-09-01",
    ends_on: "2024-12-31",
    is_current: false,
  },
  {
    id: "p-2",
    name: "2025 Bahar",
    starts_on: "2025-02-01",
    ends_on: "2025-06-30",
    is_current: true,
  },
];

const TEAMS: ReviewTeam[] = [
  {
    id: "t-1",
    name: "Squad 03",
    is_active: true,
    squad_id: 3,
    periods: [{ id: "p-2", name: "2025 Bahar" }],
    product_count: 2,
    has_any_products: true,
    updated_at: "2026-12-13T10:00:00Z",
  },
  {
    id: "t-2",
    name: "İzmir Takımı",
    is_active: false,
    squad_id: null,
    periods: [
      { id: "p-1", name: "2024 Güz" },
      { id: "p-2", name: "2025 Bahar" },
    ],
    product_count: 0,
    has_any_products: false,
    updated_at: "2026-12-13T10:00:00Z",
  },
  {
    id: "t-3",
    name: "Silinmiş Ürünlü Ekip",
    is_active: false,
    squad_id: null,
    periods: [],
    product_count: 0,
    has_any_products: true,
    updated_at: "2026-12-13T10:00:00Z",
  },
];

describe("TeamTable (T-089)", () => {
  it("ekipleri listeler; aktif ya da yumuşak silinmiş ürünü olanda silmeyi engeller", () => {
    render(<TeamTable teams={TEAMS} periods={PERIODS} />);

    expect(screen.getByText("Squad 03")).toBeTruthy();
    expect(screen.getByText("İzmir Takımı")).toBeTruthy();
    expect(screen.getByText("Silinmiş Ürünlü Ekip")).toBeTruthy();
    expect(screen.getAllByText("Aktif").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pasif").length).toBeGreaterThan(0);
    expect(screen.getByText("2024 Güz, 2025 Bahar")).toBeTruthy();
    expect(screen.getAllByText("Ürünü olduğu için silinemez")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Sil" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Düzenle" })).toHaveLength(3);
  });
});

describe("TeamTable · Diğer (CU-z8r3fee69f)", () => {
  const many = Array.from({ length: 8 }, (_, index) => ({
    ...TEAMS[0]!,
    id: `t-many-${index}`,
    name: `Ekip ${index + 1}`,
  }));

  it("ilk 5 ekibi gösterir, kalanı Diğer (3) ile açar", async () => {
    render(<TeamTable teams={many} periods={PERIODS} />);
    expect(screen.getAllByRole("rowheader")).toHaveLength(5);
    await userEvent.click(screen.getByRole("button", { name: "3 ekip daha göster" }));
    expect(screen.getAllByRole("rowheader")).toHaveLength(8);
  });
});
