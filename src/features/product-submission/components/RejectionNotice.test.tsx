import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RejectionNotice } from "./RejectionNotice";

describe("RejectionNotice", () => {
  it("gerekçeyi ve işaretli alanları Türkçe adlarıyla gösterir (AC-1.1.2-03)", () => {
    render(<RejectionNotice reason="Açıklama yetersiz." fields={["summary", "slug"]} />);
    expect(screen.getByText("Açıklama yetersiz.")).toBeInTheDocument();
    expect(screen.getByText("Özet")).toBeInTheDocument();
    expect(screen.getByText("Sayfa adresi")).toBeInTheDocument();
  });

  it("alan yoksa alan listesi çıkmaz; bilinmeyen kod olduğu gibi gösterilir", () => {
    const { rerender } = render(<RejectionNotice reason="Eksik." fields={null} />);
    expect(screen.queryByText("İşaretlenen alanlar:")).not.toBeInTheDocument();
    rerender(<RejectionNotice reason="Eksik." fields={["bilinmeyen_alan"]} />);
    expect(screen.getByText("bilinmeyen_alan")).toBeInTheDocument();
  });

  it("başlık verilmezse 'Ürün geri çevrildi', verilirse o metin gösterilir", () => {
    const { rerender } = render(<RejectionNotice reason="Eksik." fields={null} />);
    expect(screen.getByRole("heading", { name: "Ürün geri çevrildi" })).toBeInTheDocument();
    rerender(<RejectionNotice reason="Eksik." fields={null} title="Güncelleme geri çevrildi" />);
    expect(screen.getByRole("heading", { name: "Güncelleme geri çevrildi" })).toBeInTheDocument();
    expect(screen.queryByText("Ürün geri çevrildi")).not.toBeInTheDocument();
  });

  it("gerekçe HTML olarak çalıştırılmaz", () => {
    const { container } = render(<RejectionNotice reason="<b>kalın</b>" fields={null} />);
    expect(screen.getByText("<b>kalın</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });
});
