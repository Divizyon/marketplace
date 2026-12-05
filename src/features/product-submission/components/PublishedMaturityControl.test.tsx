import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/shared/result";
import type { MaturityOption } from "../types";
import { PublishedMaturityControl } from "./PublishedMaturityControl";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const action = vi.fn<(prev: FormState, fd: FormData) => Promise<FormState>>();

// Sentetik seviyeler.
const OPTIONS: MaturityOption[] = [
  { value: "demo", label: "Demo", description: null },
  { value: "beta", label: "Beta", description: null },
  { value: "live", label: "Yayında", description: null },
];

const renderControl = (maturity: string | null = "beta", hasLiveEligibleLink = false) =>
  render(
    <PublishedMaturityControl
      productId={PRODUCT_ID}
      options={OPTIONS}
      maturity={maturity}
      hasLiveEligibleLink={hasLiveEligibleLink}
      action={action}
    />,
  );

const saveButton = () => screen.getByRole("button", { name: "Olgunluğu kaydet" });

beforeEach(() => {
  action.mockReset();
  action.mockResolvedValue({ success: true });
});

describe("PublishedMaturityControl", () => {
  it("incelemeye gitmediğini ve hemen yansıdığını söyler; kayıtlı seviye seçili", () => {
    renderControl();
    expect(screen.getByText(/incelemeye gitmez; kaydedince hemen yansır/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Beta" })).toBeChecked();
  });

  it("seçim değişmediyse kaydet pasif; değişince açık", async () => {
    renderControl();
    expect(saveButton()).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Demo" }));
    expect(saveButton()).toBeEnabled();
    await userEvent.click(screen.getByRole("radio", { name: "Beta" }));
    expect(saveButton()).toBeDisabled();
  });

  it("seçilen seviyeyi ürün id'siyle gönderir; başarıdan sonra yeni değer kayıtlı sayılır", async () => {
    renderControl();
    await userEvent.click(screen.getByRole("radio", { name: "Demo" }));
    await userEvent.click(saveButton());

    const fd = action.mock.calls[0][1];
    expect(fd.get("product_id")).toBe(PRODUCT_ID);
    expect(fd.get("maturity")).toBe("demo");
    expect(await screen.findByText("Olgunluk seviyesi kaydedildi.")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it("seçim kaldırılabilir; boş seviye gönderilir", async () => {
    renderControl();
    await userEvent.click(screen.getByRole("button", { name: "Seçimi kaldır" }));
    expect(saveButton()).toBeEnabled();
    await userEvent.click(saveButton());
    expect(action.mock.calls[0][1].has("maturity")).toBe(false);
  });

  it("uygun bağlantı yoksa 'Yayında' kilitli ve uyarılı (AC-1.4.1-02); varsa seçilebilir", () => {
    const { unmount } = renderControl();
    expect(screen.getByRole("radio", { name: "Yayında" })).toBeDisabled();
    expect(screen.getByText(/canlı demo, App Store ya da Google Play/)).toBeInTheDocument();
    unmount();

    renderControl("beta", true);
    expect(screen.getByRole("radio", { name: "Yayında" })).toBeEnabled();
  });

  it("sunucu alan hatasını gösterir; seçim değişince gizler", async () => {
    action.mockResolvedValue({ fieldErrors: { maturity: "Listeden geçerli bir seviye seçin." } });
    renderControl();
    await userEvent.click(screen.getByRole("radio", { name: "Demo" }));
    await userEvent.click(saveButton());
    expect(await screen.findByText("Listeden geçerli bir seviye seçin.")).toBeInTheDocument();
    expect(saveButton()).toBeEnabled(); // başarısız kayıt kayıtlı değeri değiştirmez

    await userEvent.click(screen.getByRole("radio", { name: "Beta" }));
    expect(screen.queryByText("Listeden geçerli bir seviye seçin.")).not.toBeInTheDocument();
  });
});
