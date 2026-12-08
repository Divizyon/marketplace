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

  it("kimin ve ne zaman geri çevirdiği gösterilir: 'Program Ekibi', Europe/Istanbul saati (AC-2.3.2-03)", () => {
    render(
      <RejectionNotice
        reason="Açıklama yetersiz."
        fields={null}
        decision={{
          actor_id: "00000000-0000-4000-8000-0000000000bb",
          at: "2026-12-08T11:05:00.123456+00:00",
        }}
      />,
    );
    const line = screen.getByText(/Geri çeviren: Program Ekibi ·/);
    expect(line).toHaveTextContent(/8 Ara 2026/);
    expect(line).toHaveTextContent(/14:05/); // 11:05 UTC → 14:05 İstanbul
    expect(line.querySelector("time")).toHaveAttribute(
      "dateTime",
      "2026-12-08T11:05:00.123456+00:00",
    );
    // Kimlik ekranda gösterilmez; ad için DB sözleşmesi bekleniyor.
    expect(screen.queryByText(/0000000000bb/)).not.toBeInTheDocument();
  });

  it("karar kaydı yoksa kim/ne zaman satırı çıkmaz, gerekçe yine görünür", () => {
    render(<RejectionNotice reason="Açıklama yetersiz." fields={null} decision={null} />);
    expect(screen.queryByText(/Geri çeviren/)).not.toBeInTheDocument();
    expect(screen.getByText("Açıklama yetersiz.")).toBeInTheDocument();
  });

  it("gerekçe HTML olarak çalıştırılmaz", () => {
    const { container } = render(<RejectionNotice reason="<b>kalın</b>" fields={null} />);
    expect(screen.getByText("<b>kalın</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });
});
