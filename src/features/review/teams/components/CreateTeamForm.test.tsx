// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TeamFormAction } from "../types";
import { CreateTeamForm } from "./CreateTeamForm";

afterEach(cleanup);

describe("CreateTeamForm (T-089 · AC-6.2.2-01)", () => {
  it("Türkçe karakter yardım metnini gösterir ve eşleşmede mevcut ekibi görüntüler", async () => {
    const action: TeamFormAction = vi.fn(async () => ({
      values: { name: "qa gecmis ekip", is_active: false, period_ids: [] },
      existing_team: { id: "t-1", name: "QA Geçmiş Ekip", is_active: false },
    }));

    render(<CreateTeamForm periods={[]} action={action} />);

    expect(
      screen.getByText(
        "Büyük/küçük harf ve Türkçe karakter farkı (ş/s, ğ/g, ü/u, ö/o, ç/c, ı/i) gözetmeden benzersizdir.",
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Ekip adı/i), {
      target: { value: "qa gecmis ekip" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ekip ekle" }));

    expect(
      await screen.findByText("Bu adla kayıtlı bir ekip zaten var: QA Geçmiş Ekip"),
    ).toBeTruthy();
    expect(screen.getByText(/Mevcut durum: Pasif/)).toBeTruthy();
  });
});
