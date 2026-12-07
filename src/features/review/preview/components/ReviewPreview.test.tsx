import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ReviewPreviewData } from "../types";
import { ReviewPreview } from "./ReviewPreview";

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
const base: ReviewPreviewData = {
  product: {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "ornek-urun",
    name: "Örnek Ürün",
    status: "pending_review",
    maturity: "beta",
    updated_at: "2026-12-05T10:00:00Z",
    video_url: null,
  },
  state: { kind: "submission", actionable: true, notice: null },
  revision: null,
  images: [],
  links: [
    {
      link_type: "live_demo",
      label: "Canlı demo",
      title: "Demoyu aç",
      url: "https://ornek.com",
      check_status: "failed",
      checked_at: "2026-12-05T09:00:00Z",
    },
    {
      link_type: "app_store",
      label: "App Store",
      title: "App Store'da aç",
      url: "https://apps.apple.com/app/id1",
      check_status: null,
      checked_at: null,
    },
  ],
  members: [],
};

const panel = () => screen.getByRole("complementary", { name: "İnceleme kontrolleri" });

describe("ReviewPreview", () => {
  it("kuyruğa dönüş linki ve pasif onay/ret butonları (T-020/T-021) gösterir", () => {
    render(<ReviewPreview preview={base} />);
    expect(screen.getByRole("link", { name: /İnceleme kuyruğuna dön/ })).toHaveAttribute(
      "href",
      "/review",
    );
    expect(screen.getByRole("button", { name: "Onayla ve yayımla" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Geri çevir" })).toBeDisabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("başlıkta ürün adı ve başvuru türü; ana alanda önkoşul yer tutucusu", () => {
    render(<ReviewPreview preview={base} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "İnceleme önizlemesi: Örnek Ürün" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/İlk yayın başvurusu · İnceleme Bekliyor/)).toBeInTheDocument();
    expect(screen.getByText(/ortak ürün bileşenleri hazır olunca/)).toBeInTheDocument();
  });

  it("yan panelde kayıtlı bağlantı kontrolü sonucu görünür; kontrol yeniden çalışmaz", () => {
    render(<ReviewPreview preview={base} />);
    expect(within(panel()).getByText(/Canlı demo: Erişilemedi/)).toBeInTheDocument();
    expect(within(panel()).getByText(/App Store: Kontrol edilmedi/)).toBeInTheDocument();
    expect(within(panel()).queryByRole("button")).not.toBeInTheDocument();
  });

  it("değişen alanlar bölümü yalnızca revizyonda görünür", () => {
    const { rerender } = render(<ReviewPreview preview={base} />);
    expect(within(panel()).queryByRole("heading", { name: "Değişen alanlar" })).toBeNull();

    rerender(
      <ReviewPreview
        preview={{
          ...base,
          product: { ...base.product, status: "published" },
          state: { kind: "revision", actionable: true, notice: null },
          revision: { id: "rev-1", status: "pending", submitted_at: "2026-12-06T08:00:00Z" },
        }}
      />,
    );
    expect(within(panel()).getByRole("heading", { name: "Değişen alanlar" })).toBeInTheDocument();
    expect(screen.getByText(/Yayındaki ürünün güncellemesi/)).toBeInTheDocument();
  });

  it("geri çekilmiş başvuruda bilgilendirme gösterir, butonlar pasif", () => {
    render(
      <ReviewPreview
        preview={{
          ...base,
          state: { kind: "submission", actionable: false, notice: "Başvuru geri çekildi." },
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Başvuru geri çekildi.");
    expect(screen.getByRole("button", { name: "Onayla ve yayımla" })).toBeDisabled();
  });
});
