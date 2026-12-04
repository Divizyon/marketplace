import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/shared/result";
import type { ProductFormOptions } from "../types";
import { ProductForm } from "./ProductForm";

const validateProductDraft = vi.fn<(prev: FormState, fd: FormData) => Promise<FormState>>();
vi.mock("../actions", () => ({
  validateProductDraft: (prev: FormState, fd: FormData) => validateProductDraft(prev, fd),
}));

// Sentetik seçenekler: gerçek sözlük değerleri koda yazılmaz.
const OPTIONS: ProductFormOptions = {
  categories: [{ value: "cat_a", label: "Kategori A" }],
  platforms: [{ value: "plat_a", label: "Platform A" }],
  sources: [{ value: "src_a", label: "Kaynak A" }],
  partners: [{ value: "partner-1", label: "Partner A" }],
  technologies: ["t1", "t2", "t3", "t4", "t5", "t6"].map((v) => ({
    value: v,
    label: v.toUpperCase(),
  })),
};

beforeEach(() => {
  validateProductDraft.mockReset();
  validateProductDraft.mockResolvedValue({ success: true });
});

describe("ProductForm", () => {
  it("seçenekleri prop'tan gösterir (AC-1.1.1-02)", () => {
    render(<ProductForm options={OPTIONS} />);
    expect(screen.getByRole("option", { name: "Kategori A" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Partner A" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "T6" })).toBeInTheDocument();
  });

  it("etikette sınırı yazar ve kırpılmış uzunluğu anlık sayar (AC-1.1.1-03/04)", async () => {
    render(<ProductForm options={OPTIONS} />);
    const name = screen.getByLabelText("Ad (3–60 karakter)");
    expect(screen.getByText("0/60")).toBeInTheDocument();
    await userEvent.type(name, "  Ürün, adı!  ");
    expect(screen.getByText("10/60")).toBeInTheDocument();
  });

  it("azami sınırı yazarken ve yapıştırırken aşmaz (AC-1.1.1-04)", async () => {
    render(<ProductForm options={OPTIONS} />);
    const name = screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");
    expect(name).toHaveAttribute("maxLength", "60");

    await userEvent.click(name);
    await userEvent.paste("a".repeat(75));
    expect(name.value).toHaveLength(60);

    await userEvent.type(name, "b");
    expect(name.value).toHaveLength(60);
    expect(screen.getByText("60/60")).toBeInTheDocument();
  });

  it("açıklamayı düz metin olarak önizler, HTML çalıştırmaz", async () => {
    render(<ProductForm options={OPTIONS} />);
    const text = "**kalın** <b>etiket</b>";
    fireEvent.change(screen.getByLabelText("Açıklama (300–3.000 karakter)"), {
      target: { value: text },
    });
    await userEvent.click(screen.getByRole("button", { name: "Önizle" }));
    const preview = screen.getByTestId("description-preview");
    expect(preview).toHaveTextContent(text);
    expect(preview.querySelector("b")).toBeNull();
    expect(screen.getByText(/Markdown biçimlendirmesi henüz gösterilmiyor/)).toBeInTheDocument();
  });

  it("en fazla 5 teknoloji seçtirir", async () => {
    render(<ProductForm options={OPTIONS} />);
    for (const label of ["T1", "T2", "T3", "T4", "T5"]) {
      await userEvent.click(screen.getByRole("checkbox", { name: label }));
    }
    expect(screen.getByRole("checkbox", { name: "T6" })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "T1" }));
    expect(screen.getByRole("checkbox", { name: "T6" })).toBeEnabled();
  });

  it("alan hatasını kırmızı çerçeve (aria-invalid) ve mesajla gösterir, yazılanı korur (AC-1.1.1-05)", async () => {
    validateProductDraft.mockResolvedValue({
      fieldErrors: { name: "Ad en az 3 karakter olmalı.", category: "Kategori zorunludur." },
    });
    render(<ProductForm options={OPTIONS} />);
    const name = screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");
    await userEvent.type(name, "ab");
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));

    expect(await screen.findByText("Ad en az 3 karakter olmalı.")).toBeInTheDocument();
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription(/Ad en az 3 karakter olmalı\./);
    expect(screen.getByLabelText("Kategori")).toHaveAttribute("aria-invalid", "true");
    expect(name.value).toBe("ab");
  });

  it("form verisini action'a gönderir", async () => {
    render(<ProductForm options={OPTIONS} />);
    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "Ürün");
    await userEvent.click(screen.getByRole("checkbox", { name: "T2" }));
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));

    expect(await screen.findByRole("status")).toBeInTheDocument();
    const fd = validateProductDraft.mock.calls[0][1];
    expect(fd.get("name")).toBe("Ürün");
    expect(fd.getAll("technologies")).toEqual(["t2"]);
  });
});
