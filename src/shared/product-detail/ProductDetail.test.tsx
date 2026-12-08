import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductDetail, isHttpsUrl, type ProductDetailData } from "./ProductDetail";

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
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

  it("isteğe bağlı prop'lar verilmezse ek bölüm ve vurgu çizmez (vitrin görünümü)", () => {
    const { container } = render(<ProductDetail product={base} />);
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(container.querySelector("[data-field]")).toBeNull();
  });

  it("galeri, video, bağlantı, ekip ve destek e-postası bölümlerini gösterir", () => {
    render(
      <ProductDetail
        product={base}
        images={[
          { id: "img-1", url: "https://depo.ornek.com/imzali-1" },
          { id: "img-2", url: null },
        ]}
        video_url="https://www.youtube.com/watch?v=ornek"
        links={[{ link_type: "live_demo", title: "Canlı Demo", url: "https://ornek.com" }]}
        members={[
          { user_id: "u1", name: "Deneme Kişi", project_role_label: "Geliştirici" },
          { user_id: "u2", name: null, project_role_label: null },
        ]}
        support_email="destek@ornek.com"
      />,
    );

    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Videoyu izle" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=ornek",
    );
    expect(screen.getByRole("link", { name: "Canlı Demo" })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    expect(screen.getByText("Deneme Kişi")).toBeInTheDocument();
    expect(screen.getByText("Ekip üyesi")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "destek@ornek.com" })).toHaveAttribute(
      "href",
      "mailto:destek@ornek.com",
    );
  });

  it("platform ve partner verilince satırlarını gösterir, verilmezse çizmez", () => {
    const { rerender } = render(
      <ProductDetail product={base} platform_label="Web" partner_name="Örnek Partner" />,
    );
    expect(screen.getByText("Web", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText(/Örnek Partner/)).toBeInTheDocument();

    rerender(<ProductDetail product={base} platform_label={null} partner_name={null} />);
    expect(screen.queryByText("Platform:")).not.toBeInTheDocument();
    expect(screen.queryByText("Partner:")).not.toBeInTheDocument();
  });

  it("platform ve partner verilince vurgulanabilir", () => {
    const { container } = render(
      <ProductDetail
        product={base}
        platform_label="Web"
        partner_name="Örnek Partner"
        highlightedFields={["platform", "partner_id"]}
      />,
    );
    const highlighted = [...container.querySelectorAll('[data-highlighted="true"]')].map((el) =>
      el.getAttribute("data-field"),
    );
    expect(highlighted).toEqual(["platform", "partner_id"]);
  });

  it("galeri görsellerini büyütme düğmesiyle ve verilen sırayla gösterir", () => {
    render(
      <ProductDetail
        product={base}
        images={[
          { id: "b", url: "https://depo.ornek.com/2" },
          { id: "a", url: "https://depo.ornek.com/1" },
        ]}
      />,
    );
    const buttons = screen.getAllByRole("button", { name: /büyüt/ });
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Örnek Ürün görseli 1, büyüt",
      "Örnek Ürün görseli 2, büyüt",
    ]);
    expect(screen.getAllByRole("img")[0]).toHaveAttribute("src", "https://depo.ornek.com/2");
  });

  it("bağlantı ve videoda yalnızca https: adresleri çizer (B-15)", () => {
    render(
      <ProductDetail
        product={base}
        video_url="javascript:alert(1)"
        links={[
          { link_type: "live_demo", title: "Betik", url: "javascript:alert(1)" },
          { link_type: "docs", title: "Veri", url: "data:text/html,<b>x</b>" },
          { link_type: "app_store", title: "Göreli", url: "/yerel" },
          { link_type: "source_code", title: "Kod", url: "http://ornek.com/kod" },
          { link_type: "play_store", title: "Mağaza", url: "https://ornek.com/magaza" },
        ]}
      />,
    );

    expect(screen.queryByText("Tanıtım videosu")).not.toBeInTheDocument();
    expect(screen.queryByText("Betik")).not.toBeInTheDocument();
    expect(screen.queryByText("Veri")).not.toBeInTheDocument();
    expect(screen.queryByText("Göreli")).not.toBeInTheDocument();
    expect(screen.queryByText("Kod")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Mağaza" })).toBeInTheDocument();
  });

  it("http: video ve bağlantıları çizmez (B-15)", () => {
    render(
      <ProductDetail
        product={base}
        video_url="http://www.youtube.com/watch?v=ornek"
        links={[{ link_type: "live_demo", title: "Düz HTTP", url: "http://ornek.com" }]}
      />,
    );

    expect(screen.queryByText("Tanıtım videosu")).not.toBeInTheDocument();
    expect(screen.queryByText("Bağlantılar")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("isHttpsUrl yalnızca https: kabul eder", () => {
    expect(isHttpsUrl("https://ornek.com")).toBe(true);
    expect(isHttpsUrl("HTTPS://ornek.com")).toBe(true);
    expect(isHttpsUrl("http://ornek.com")).toBe(false);
    expect(isHttpsUrl("JavaScript:alert(1)")).toBe(false);
    expect(isHttpsUrl("mailto:a@ornek.com")).toBe(false);
    expect(isHttpsUrl("ftp://ornek.com")).toBe(false);
    expect(isHttpsUrl("ornek.com")).toBe(false);
  });

  it("highlightedFields'taki gösterilen alanları vurgular, gösterilmeyenleri yok sayar", () => {
    const { container } = render(
      <ProductDetail
        product={base}
        links={[{ link_type: "docs", title: "Belgeler", url: "https://ornek.com/belge" }]}
        members={[{ user_id: "u1", name: "Deneme Kişi", project_role_label: null }]}
        support_email="destek@ornek.com"
        highlightedFields={["name", "links", "members", "platform", "technologies", "images"]}
      />,
    );

    const highlighted = [...container.querySelectorAll('[data-highlighted="true"]')].map((el) =>
      el.getAttribute("data-field"),
    );
    // images: galeri verilmediği için bölüm yok; platform/technologies: bileşen göstermiyor.
    expect(highlighted).toEqual(["name", "links", "members"]);
    expect(screen.getAllByText("Değişti")).toHaveLength(3);
    expect(container.querySelector('[data-field="support_email"]')).not.toHaveAttribute(
      "data-highlighted",
    );
  });
});
