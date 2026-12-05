import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MaturityActionState } from "../revision-types";
import type { MaturityOption } from "../types";
import { PublishedMaturityControl } from "./PublishedMaturityControl";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const V1 = "2026-12-05T10:00:00.000000+00:00";
const V2 = "2026-12-05T10:05:00.000000+00:00";
const action = vi.fn<(prev: MaturityActionState, fd: FormData) => Promise<MaturityActionState>>();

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
      productUpdatedAt={V1}
      options={OPTIONS}
      maturity={maturity}
      hasLiveEligibleLink={hasLiveEligibleLink}
      action={action}
    />,
  );

const saveButton = () => screen.getByRole("button", { name: "Olgunluğu kaydet" });

beforeEach(() => {
  action.mockReset();
  action.mockResolvedValue({ success: true, updatedAt: V2 });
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

  it("seçilen seviyeyi ürün id'si ve sürümüyle gönderir; başarıdan sonra yeni değer kayıtlı sayılır", async () => {
    renderControl();
    await userEvent.click(screen.getByRole("radio", { name: "Demo" }));
    await userEvent.click(saveButton());

    const fd = action.mock.calls[0][1];
    expect(fd.get("product_id")).toBe(PRODUCT_ID);
    expect(fd.get("product_updated_at")).toBe(V1);
    expect(fd.get("maturity")).toBe("demo");
    expect(await screen.findByText("Olgunluk seviyesi kaydedildi.")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it("başarıda dönen yeni sürüm sonraki kayıtta gönderilir (Ö-2)", async () => {
    renderControl();
    await userEvent.click(screen.getByRole("radio", { name: "Demo" }));
    await userEvent.click(saveButton());
    await screen.findByText("Olgunluk seviyesi kaydedildi.");

    await userEvent.click(screen.getByRole("radio", { name: "Beta" }));
    await userEvent.click(saveButton());
    expect(action).toHaveBeenCalledTimes(2);
    expect(action.mock.calls[1][1].get("product_updated_at")).toBe(V2);
  });

  it("çakışmada mesajı gösterir; sürüm ve kayıtlı değer değişmez", async () => {
    action.mockResolvedValueOnce({
      error: "Olgunluk seviyesi kaydedilmedi: başka biri ürünü daha yeni kaydetmiş.",
    });
    renderControl();
    await userEvent.click(screen.getByRole("radio", { name: "Demo" }));
    await userEvent.click(saveButton());
    expect(await screen.findByText(/başka biri ürünü daha yeni kaydetmiş/)).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();

    await userEvent.click(saveButton());
    expect(action.mock.calls[1][1].get("product_updated_at")).toBe(V1);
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
