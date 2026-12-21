import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listReviewPeriods } = vi.hoisted(() => ({ listReviewPeriods: vi.fn() }));
vi.mock("@/lib/auth/permissions", () => ({
  PROGRAM_TEAM_REQUIRED: "yetkisiz",
  requireProgramTeam: async () => {},
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
vi.mock("../queries", () => ({ listReviewPeriods }));
vi.mock("../actions", () => ({ createPeriodAction: vi.fn() }));
vi.mock("./CreatePeriodForm", () => ({ CreatePeriodForm: () => null }));
vi.mock("./PeriodTable", () => ({
  PeriodTable: ({ periods }: { periods: unknown[] }) => <p>{periods.length} dönem çizildi</p>,
}));

const { PeriodsSection } = await import("./PeriodsSection");

beforeEach(() => listReviewPeriods.mockReset());

describe("PeriodsSection · sayfalama (CU-z8r3fee69f)", () => {
  it("tabloya yalnız o sayfanın 5 dönemi gider; Sonraki bağlantısı çıkar", async () => {
    const data = Array.from({ length: 8 }, (_, index) => ({ id: `p-${index}` }));
    listReviewPeriods.mockResolvedValue({ ok: true, data });
    render(await PeriodsSection({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText("5 dönem çizildi")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/review/periods?page=2",
    );
  });

  it("2. sayfada kalan 3 dönem gelir", async () => {
    const data = Array.from({ length: 8 }, (_, index) => ({ id: `p-${index}` }));
    listReviewPeriods.mockResolvedValue({ ok: true, data });
    render(await PeriodsSection({ searchParams: Promise.resolve({ page: "2" }) }));
    expect(screen.getByText("3 dönem çizildi")).toBeInTheDocument();
  });
});
