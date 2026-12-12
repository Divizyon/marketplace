import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PeriodOption } from "@/shared/periods/types";
import type { FormState } from "@/shared/result";
import { NO_PERIOD_LABEL, PERIOD_MESSAGES } from "../messages";
import { PERIOD_FORM_HINT, ProductPeriodForm } from "./product_period_form";

const PERIODS: PeriodOption[] = [
  {
    id: "p-2027",
    name: "2027 Bahar",
    starts_on: "2027-01-01",
    ends_on: "2027-06-30",
    is_current: false,
  },
  {
    id: "p-2026",
    name: "2026 Güz",
    starts_on: "2026-09-01",
    ends_on: "2026-12-31",
    is_current: true,
  },
];

describe("ProductPeriodForm (T-092 · AC-6.3.1-03)", () => {
  it("ürünün dönemini seçili gösterir; Güncel Dönem işaretli, boşaltma seçeneği var", () => {
    render(<ProductPeriodForm periodId="p-2027" periods={PERIODS} action={vi.fn()} />);
    const select = screen.getByLabelText<HTMLSelectElement>("Dönem");
    expect(select).toHaveValue("p-2027");
    expect(select).toHaveAccessibleDescription(PERIOD_FORM_HINT);
    expect(screen.getByRole("option", { name: "2026 Güz (Güncel Dönem)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: NO_PERIOD_LABEL })).toHaveValue("");
  });

  it("dönemsiz ürün 'Dönem yok' seçili açılır", () => {
    render(<ProductPeriodForm periodId={null} periods={PERIODS} action={vi.fn()} />);
    expect(screen.getByLabelText("Dönem")).toHaveValue("");
  });

  it("seçilen dönemi gönderir ve başarı mesajı gösterir", async () => {
    const action = vi.fn<(s: FormState, fd: FormData) => Promise<FormState>>();
    action.mockResolvedValue({ success: true });
    render(<ProductPeriodForm periodId={null} periods={PERIODS} action={action} />);

    await userEvent.selectOptions(screen.getByLabelText("Dönem"), "p-2026");
    await userEvent.click(screen.getByRole("button", { name: "Dönemi kaydet" }));

    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(action.mock.calls[0][1].get("period_id")).toBe("p-2026");
    expect(await screen.findByText(PERIOD_MESSAGES.saved)).toBeInTheDocument();
  });

  it("hata mesajını gösterir", async () => {
    const action = vi.fn().mockResolvedValue({ error: PERIOD_MESSAGES.changed });
    render(<ProductPeriodForm periodId="p-2026" periods={PERIODS} action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Dönemi kaydet" }));
    expect(await screen.findByText(PERIOD_MESSAGES.changed)).toBeInTheDocument();
  });
});
