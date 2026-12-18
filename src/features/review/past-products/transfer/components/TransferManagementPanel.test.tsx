// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TransferPanelData } from "../types";
import { TransferManagementPanel } from "./TransferManagementPanel";

afterEach(cleanup);

const DATA: TransferPanelData = {
  current_owner: { user_id: "u-1", name: "Ali Uğur" },
  candidates: [
    { id: "11111111-1111-4111-8111-111111111111", name: "Ali", surname: "Uğur" },
    { id: "22222222-2222-4222-8222-222222222222", name: "Elif", surname: "Gökçe" },
  ],
  unmatched_guests: [
    {
      id: "33333333-3333-4333-8333-333333333333",
      full_name: "Elif Gökçe",
      project_role_label: "Frontend",
    },
  ],
};

describe("TransferManagementPanel (T-091)", () => {
  it("mevcut Ürün Sahibini, devret ve geri al düğmelerini ve eşleştirme seçeneğini gösterir", () => {
    render(
      <TransferManagementPanel
        product_name="Geçmiş Ürün"
        data={DATA}
        transferAction={vi.fn(async () => ({ success: true }))}
        revertAction={vi.fn(async () => ({ success: true }))}
      />,
    );

    const ownerRow = screen.getByText("Mevcut Ürün Sahibi:").closest("p");
    expect(ownerRow?.textContent).toContain("Ali Uğur");
    expect(screen.getByRole("button", { name: "Yönetimi devret" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Devri geri al" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Elif Gökçe · Frontend")).toBeTruthy();
  });
});
