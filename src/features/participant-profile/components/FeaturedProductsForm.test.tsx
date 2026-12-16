// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { FeaturedProductsData, SetFeaturedProductsAction } from "../types";
import { FeaturedProductsForm, NO_FEATURED_OPTIONS_TEXT } from "./FeaturedProductsForm";

// Sentetik veri.
const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000a2";
const DATA: FeaturedProductsData = {
  options: [
    { product_id: A, name: "Örnek Ürün" },
    { product_id: B, name: "Çizim Aracı" },
  ],
  selected: [B],
};

describe("FeaturedProductsForm (T-111 · AC-7.1.1-03)", () => {
  it("üç sıralı seçim alanı; mevcut seçim dolu gelir", () => {
    render(<FeaturedProductsForm data={DATA} action={vi.fn()} />);
    expect(screen.getByLabelText("1. öne çıkan")).toHaveValue(B);
    expect(screen.getByLabelText("2. öne çıkan")).toHaveValue("");
    expect(screen.getByLabelText("3. öne çıkan")).toBeInTheDocument();
  });

  it("seçimi gönderir ve sonucu duyurur", async () => {
    const action = vi.fn<SetFeaturedProductsAction>(async () => ({
      success: true,
      product_ids: [B, A],
    }));
    render(<FeaturedProductsForm data={DATA} action={action} />);

    await userEvent.selectOptions(screen.getByLabelText("2. öne çıkan"), A);
    await userEvent.click(screen.getByRole("button", { name: "Kaydet" }));

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const form_data = action.mock.calls[0][1];
    expect(form_data.get("featured_1")).toBe(B);
    expect(form_data.get("featured_2")).toBe(A);
    expect(form_data.get("featured_3")).toBe("");
    expect(await screen.findByText("Öne çıkan ürünler kaydedildi.")).toBeInTheDocument();
  });

  it("hata mesajını gösterir", async () => {
    const action = vi.fn<SetFeaturedProductsAction>(async () => ({ error: "Kaydedilemedi." }));
    render(<FeaturedProductsForm data={DATA} action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByText("Kaydedilemedi.")).toBeInTheDocument();
  });

  it("seçilebilecek ürün yoksa açıklama gösterir", () => {
    render(<FeaturedProductsForm data={{ options: [], selected: [] }} action={vi.fn()} />);
    expect(screen.getByText(NO_FEATURED_OPTIONS_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kaydet" })).not.toBeInTheDocument();
  });
});
