import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductDetail, type ProductDetailData } from "./ProductDetail";

const base: ProductDetailData = {
  name: "Örnek Ürün",
  summary: "Ürünü tek cümlede anlatan sentetik bir özet metni.",
  description: "<script>alert(1)</script> düz metin olarak görünmeli",
  category: "Web",
  maturity: "beta",
  updatedAt: "2026-11-28T10:00:00Z",
  isArchived: false,
};

describe("ProductDetail", () => {
  it("ürün bilgilerini ve olgunluk etiketini gösterir", () => {
    render(<ProductDetail product={base} />);
    expect(screen.getByRole("heading", { name: "Örnek Ürün" })).toBeInTheDocument();
    expect(screen.getByText(/Beta/)).toBeInTheDocument();
    expect(screen.queryByText("Arşiv")).not.toBeInTheDocument();
  });

  it("açıklamadaki HTML'i çalıştırmaz, düz metin gösterir", () => {
    const { container } = render(<ProductDetail product={base} />);
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/<script>/)).toBeInTheDocument();
  });

  it("arşivlenmiş üründe Arşiv rozeti gösterir", () => {
    render(<ProductDetail product={{ ...base, isArchived: true }} />);
    expect(screen.getByText("Arşiv")).toBeInTheDocument();
  });
});
