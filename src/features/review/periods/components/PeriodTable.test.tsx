import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ReviewPeriod } from "../types";
import { PeriodTable } from "./PeriodTable";

vi.mock("../actions", () => ({
  updatePeriodAction: vi.fn(),
  deletePeriodAction: vi.fn(),
}));

const PERIODS: ReviewPeriod[] = [
  {
    id: "p2",
    name: "2026 Güz",
    starts_on: "2026-09-01",
    ends_on: "2027-01-31",
    is_current: true,
    product_count: 0,
    updated_at: "2026-12-12T10:00:00+00:00",
  },
  {
    id: "p1",
    name: "2025",
    starts_on: "2025-01-01",
    ends_on: "2025-12-31",
    is_current: false,
    product_count: 3,
    updated_at: "2026-12-12T09:00:00+00:00",
  },
];

function rowOf(name: string) {
  const header = screen.getByRole("rowheader", { name: new RegExp(`^${name}`) });
  return header.closest("tr") as HTMLTableRowElement;
}

describe("PeriodTable", () => {
  it("dönemleri verilen sırayla, tarih ve ürün sayısıyla listeler", () => {
    render(<PeriodTable periods={PERIODS} />);

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByRole("rowheader")).toHaveTextContent("2026 Güz");
    expect(within(rows[1]).getByRole("rowheader")).toHaveTextContent("2025");
    expect(within(rowOf("2025")).getByText("3")).toBeInTheDocument();
  });

  it("yalnız bugünü içeren dönemi Güncel Dönem rozetiyle işaretler", () => {
    render(<PeriodTable periods={PERIODS} />);

    expect(within(rowOf("2026 Güz")).getByText("Güncel Dönem")).toBeInTheDocument();
    expect(within(rowOf("2025")).queryByText("Güncel Dönem")).not.toBeInTheDocument();
  });

  it("ürünü olan dönemde Sil yerine nedenini gösterir", () => {
    render(<PeriodTable periods={PERIODS} />);

    expect(within(rowOf("2025")).queryByRole("button", { name: "Sil" })).not.toBeInTheDocument();
    expect(within(rowOf("2025")).getByText("Ürünü olduğu için silinemez")).toBeInTheDocument();
    expect(within(rowOf("2026 Güz")).getByRole("button", { name: "Sil" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Düzenle" })).toHaveLength(2);
  });
});

describe("PeriodTable · Diğer (CU-z8r3fee69f)", () => {
  const many = Array.from({ length: 7 }, (_, index) => ({
    ...PERIODS[0]!,
    id: `pm-${index}`,
    name: `Dönem ${index + 1}`,
  }));

  it("ilk 5 dönemi gösterir, kalanı Diğer (2) ile açar", async () => {
    render(<PeriodTable periods={many} />);
    expect(screen.getAllByRole("rowheader")).toHaveLength(5);
    await userEvent.click(screen.getByRole("button", { name: "2 dönem daha göster" }));
    expect(screen.getAllByRole("rowheader")).toHaveLength(7);
  });
});
