// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ProfileProductCard, PublicProfilePage } from "../public-profile";
import { NO_PRODUCTS_TEXT, PublicProfile } from "./PublicProfile";

// Sentetik veri.
function card(id: string, overrides: Partial<ProfileProductCard> = {}): ProfileProductCard {
  return {
    product_id: id,
    slug: `urun-${id}`,
    role_label: "Frontend",
    archived: false,
    period: null,
    card: {
      name: `Ürün ${id}`,
      summary: "Özet",
      category: "Eğitim",
      maturity: "beta",
      coverUrl: null,
    },
    ...overrides,
  };
}

const PAGE: PublicProfilePage = {
  profile: {
    user_id: "00000000-0000-4000-8000-000000000001",
    name: "Ayşe",
    surname: "Yılmaz",
    headline: "Ön yüz geliştirici",
    bio: "Kısa tanıtım metni.",
    show_periods: true,
    show_badges: true,
    show_collaborators: true,
    show_timeline: true,
    accepts_contact_requests: false,
  },
  featured: [card("f")],
  products: [card("a")],
  archived: [card("z", { archived: true, role_label: "Backend" })],
  periods: [{ id: "p1", name: "2026 Bahar", starts_on: "2026-02-01", ends_on: "2026-06-30" }],
};

describe("PublicProfile (T-111 · AC-7.1.1)", () => {
  it("ad, başlık, kısa tanıtım ve dönemleri gösterir", () => {
    render(<PublicProfile page={PAGE} />);
    expect(screen.getByRole("heading", { level: 1, name: "Ayşe Yılmaz" })).toBeInTheDocument();
    expect(screen.getByText("Ön yüz geliştirici")).toBeInTheDocument();
    expect(screen.getByText("Kısa tanıtım metni.")).toBeInTheDocument();
    const periods = screen.getByRole("region", { name: "Dönemler" });
    expect(within(periods).getByText("2026 Bahar")).toBeInTheDocument();
  });

  it("öne çıkanlar ayrı bölümde; arşivlenen ürün sonda 'Arşiv' rozetiyle, rolüyle", () => {
    render(<PublicProfile page={PAGE} />);
    const featured = screen.getByRole("region", { name: "Öne çıkan" });
    expect(within(featured).getByRole("link", { name: "Ürün f ürününü incele" })).toHaveAttribute(
      "href",
      "/showcase/urun-f",
    );

    const products = screen.getByRole("region", { name: "Ürünler" });
    const items = within(products).getAllByRole("listitem");
    expect(items.map((li) => within(li).getByRole("heading").textContent)).toEqual([
      "Ürün a",
      "Ürün z",
    ]);
    expect(within(items[1]).getByText("Arşiv")).toBeInTheDocument();
    expect(within(items[1]).getByText("Backend")).toBeInTheDocument();
    expect(within(items[0]).queryByText("Arşiv")).not.toBeInTheDocument();
  });

  it("ürünü yoksa boş durum metni; dönem ve öne çıkan bölümü çizilmez", () => {
    render(
      <PublicProfile page={{ ...PAGE, featured: [], products: [], archived: [], periods: [] }} />,
    );
    expect(screen.getByText(NO_PRODUCTS_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Dönemler" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Öne çıkan" })).not.toBeInTheDocument();
  });

  it("e-posta ya da telefon göstermez (AC-7.1.1-05)", () => {
    const { container } = render(<PublicProfile page={PAGE} />);
    expect(container.textContent).not.toMatch(/@|\+90|e-posta|telefon/i);
  });
});
