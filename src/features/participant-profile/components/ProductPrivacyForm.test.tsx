// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MemberProduct, SetProductHiddenAction } from "../types";
import { NO_PRODUCTS_TEXT, PRODUCT_PRIVACY_NOTICE, ProductPrivacyForm } from "./ProductPrivacyForm";

afterEach(cleanup);

// Sentetik veri.
const PRODUCTS: MemberProduct[] = [
  {
    product_id: "00000000-0000-4000-8000-0000000000a1",
    name: "Örnek Ürün",
    status: "published",
    hidden: false,
  },
  {
    product_id: "00000000-0000-4000-8000-0000000000a2",
    name: null,
    status: "draft",
    hidden: true,
  },
];

function checkbox(name: string) {
  return screen.getByRole("checkbox", { name: `Bu üründe adım görünmesin (${name})` });
}

describe("ProductPrivacyForm (T-110)", () => {
  it("üyesi olunan her ürün durumuyla ve seçeneğiyle listelenir (AC-7.2.2-02)", () => {
    render(<ProductPrivacyForm products={PRODUCTS} action={vi.fn()} />);

    expect(checkbox("Örnek Ürün")).not.toBeChecked();
    expect(checkbox("Adsız taslak")).toBeChecked();
    expect(screen.getByText("Yayında")).toBeInTheDocument();
    expect(screen.getByText("Taslak")).toBeInTheDocument();
  });

  it("üyelik ve rozet etkisini açıklar (AC-7.2.2-03)", () => {
    render(<ProductPrivacyForm products={PRODUCTS} action={vi.fn()} />);

    expect(screen.getByText(PRODUCT_PRIVACY_NOTICE)).toBeInTheDocument();
  });

  it("işaretlenince anında kaydedilir (AC-7.2.2-04)", async () => {
    const action = vi.fn<SetProductHiddenAction>(async () => ({
      success: true,
      product_id: PRODUCTS[0].product_id,
      hidden: true,
    }));
    render(<ProductPrivacyForm products={PRODUCTS} action={action} />);

    await userEvent.click(checkbox("Örnek Ürün"));

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const form_data = action.mock.calls[0][1];
    expect(form_data.get("product_id")).toBe(PRODUCTS[0].product_id);
    expect(form_data.get("hidden")).toBe("true");
    expect(
      await screen.findByText("Kaydedildi: Örnek Ürün ürününde adın gizli."),
    ).toBeInTheDocument();
  });

  it("işaret kaldırılınca hidden=false gönderilir", async () => {
    const action = vi.fn<SetProductHiddenAction>(async () => ({
      success: true,
      product_id: PRODUCTS[1].product_id,
      hidden: false,
    }));
    render(<ProductPrivacyForm products={PRODUCTS} action={action} />);

    await userEvent.click(checkbox("Adsız taslak"));

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action.mock.calls[0][1].get("hidden")).toBe("false");
  });

  it("hata olursa mesaj gösterilir ve seçim geri döner", async () => {
    const action = vi.fn<SetProductHiddenAction>(async () => ({
      error: "Ürün ayarı kaydedilemedi. Birazdan tekrar dene.",
      product_id: PRODUCTS[0].product_id,
      hidden: true,
    }));
    render(<ProductPrivacyForm products={PRODUCTS} action={action} />);

    await userEvent.click(checkbox("Örnek Ürün"));

    expect(
      await screen.findByText("Ürün ayarı kaydedilemedi. Birazdan tekrar dene."),
    ).toBeInTheDocument();
    expect(checkbox("Örnek Ürün")).not.toBeChecked();
  });

  it("ürün yoksa boş durum metni gösterilir", () => {
    render(<ProductPrivacyForm products={[]} action={vi.fn()} />);

    expect(screen.getByText(NO_PRODUCTS_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});
