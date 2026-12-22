// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ProfileProductCard, PublicProfilePage } from "../public-profile";
import { NO_FILTERED_PRODUCTS_TEXT, NO_PRODUCTS_TEXT, PublicProfile } from "./PublicProfile";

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
    avatar_url: null,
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
  timeline: null,
  photo_url: null,
  badges: [],
  active_badge: null,
  filtered: null,
  collaborators: [],
};

const TIMELINE_PAGE: PublicProfilePage = {
  ...PAGE,
  timeline: [
    {
      key: "2026-02-01|2026 Bahar",
      period: { name: "2026 Bahar", starts_on: "2026-02-01", ends_on: "2026-06-30" },
      nodes: [
        {
          product_id: "a",
          slug: "urun-a",
          name: "Ürün a",
          role_label: "Frontend",
          archived: false,
          first_published_at: "2026-03-01T09:00:00Z",
          maturity_steps: [],
          role_changes: [],
        },
      ],
    },
  ],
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

  it("öne çıkanlar bento ızgarasında, sırasıyla ve ürün sayısını taşıyarak (AC-7.1.1-04)", () => {
    render(<PublicProfile page={{ ...PAGE, featured: [card("f"), card("g"), card("h")] }} />);
    const featured = screen.getByRole("region", { name: "Öne çıkan" });
    const list = within(featured).getByRole("list");
    expect(list).toHaveAttribute("data-count", "3");
    expect(
      within(list)
        .getAllByRole("link")
        .map((a) => a.getAttribute("aria-label")),
    ).toEqual(["Ürün f ürününü incele", "Ürün g ürününü incele", "Ürün h ürününü incele"]);
    const products = screen.getByRole("region", { name: "Ürünler" });
    expect(within(products).getByRole("list")).not.toHaveAttribute("data-count");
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

  it("e-posta ya da telefon göstermez (AC-7.1.1-02)", () => {
    const { container } = render(<PublicProfile page={PAGE} />);
    expect(container.textContent).not.toMatch(/@|\+90|e-posta|telefon/i);
  });

  it("fotoğraf varsa başlıkta fotoğraf, yoksa robot", () => {
    const { unmount } = render(
      <PublicProfile page={{ ...PAGE, photo_url: "https://example.invalid/u1.jpg" }} />,
    );
    expect(screen.getByTestId("profile-photo")).toHaveAttribute(
      "src",
      "https://example.invalid/u1.jpg",
    );
    unmount();
    const { container } = render(<PublicProfile page={PAGE} />);
    expect(screen.queryByTestId("profile-photo")).not.toBeInTheDocument();
    expect(container.querySelector("header svg")).toBeInTheDocument();
  });
});

describe("PublicProfile · rozetler ve birlikte çalıştıkları (T-113 · AC-7.1.3)", () => {
  const FRONTEND = { kind: "role", code: "frontend", label: "Frontend", product_count: 2 } as const;
  const BADGE_PAGE: PublicProfilePage = {
    ...PAGE,
    badges: [FRONTEND],
    collaborators: [
      {
        user_id: "00000000-0000-4000-8000-000000000002",
        name: "Deniz",
        surname: "Ak",
        photo_url: null,
        shared_product_count: 2,
      },
    ],
  };

  it("rozet ve kişi yoksa iki bölüm de başlığıyla birlikte çizilmez", () => {
    render(<PublicProfile page={PAGE} />);
    expect(screen.queryByRole("region", { name: "Yetkinlikler" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Birlikte çalıştıkları" })).not.toBeInTheDocument();
  });

  it("bölüm sırası: dönemler, öne çıkan, yetkinlikler, ürünler, birlikte çalıştıkları", () => {
    render(<PublicProfile page={BADGE_PAGE} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Dönemler",
      "Öne çıkan",
      "Yetkinlikler",
      "Ürünler",
      "Birlikte çalıştıkları",
    ]);
  });

  it("filtre yokken özet boş, temizleme bağlantısı yok", () => {
    render(<PublicProfile page={BADGE_PAGE} />);
    const section = screen.getByRole("region", { name: "Ürünler" });
    expect(section.querySelector('[aria-live="polite"]')).toBeEmptyDOMElement();
    expect(within(section).queryByRole("link", { name: "Filtreyi temizle" })).toBeNull();
  });

  it("filtre etkinken başlık 'Ürünler' kalır; özet canlı bölgede, temizleme bağlantısı yanında", () => {
    render(
      <PublicProfile
        page={{ ...BADGE_PAGE, active_badge: FRONTEND, filtered: [card("f"), card("a")] }}
      />,
    );
    // Üstteki bölümler yerinde kalır (sayfa kaymaz).
    expect(screen.getByRole("region", { name: "Öne çıkan" })).toBeInTheDocument();
    const section = screen.getByRole("region", { name: "Ürünler" });
    expect(section.querySelector('[aria-live="polite"]')).toHaveTextContent("Frontend · 2 ürün");
    expect(
      within(section)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(["Ürün f", "Ürün a"]);
    expect(within(section).getByRole("link", { name: "Filtreyi temizle" })).toHaveAttribute(
      "href",
      "/participants/00000000-0000-4000-8000-000000000001",
    );
    // Kişiler filtreden etkilenmez.
    expect(screen.getByRole("region", { name: "Birlikte çalıştıkları" })).toBeInTheDocument();
  });

  it("filtreye uyan ürün yoksa boş durum metni ve yanında tek 'Filtreyi temizle'", () => {
    render(<PublicProfile page={{ ...BADGE_PAGE, active_badge: FRONTEND, filtered: [] }} />);
    const section = screen.getByRole("region", { name: "Ürünler" });
    expect(within(section).getByText(NO_FILTERED_PRODUCTS_TEXT)).toBeInTheDocument();
    expect(section.querySelector('[aria-live="polite"]')).toHaveTextContent("Frontend · 0 ürün");
    expect(within(section).getAllByRole("link", { name: "Filtreyi temizle" })).toHaveLength(1);
  });

  it("bütün ürünleri öne çıkandaysa filtre yokken boş 'Ürünler' başlığı çizilmez", () => {
    render(<PublicProfile page={{ ...BADGE_PAGE, products: [], archived: [] }} />);
    expect(screen.queryByRole("region", { name: "Ürünler" })).not.toBeInTheDocument();
  });
});

describe("PublicProfile · sekmeler (T-112)", () => {
  it("show_timeline kapalıysa (timeline null) sekme çubuğu yok, ?tab=journey de profili açar", () => {
    render(<PublicProfile page={PAGE} tab="journey" />);
    expect(screen.queryByRole("navigation", { name: "Profil bölümleri" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Yolculuk" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Ürünler" })).toBeInTheDocument();
  });

  it("varsayılan sekme Profil; Yolculuk bağlantısı ?tab=journey adresine gider", () => {
    render(<PublicProfile page={TIMELINE_PAGE} />);
    const nav = screen.getByRole("navigation", { name: "Profil bölümleri" });
    expect(within(nav).getByRole("link", { name: "Profil" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Yolculuk" })).toHaveAttribute(
      "href",
      "/participants/00000000-0000-4000-8000-000000000001?tab=journey",
    );
    expect(screen.getByRole("region", { name: "Ürünler" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Yolculuk" })).not.toBeInTheDocument();
  });

  it("Yolculuk sekmesinde çizelge görünür, profil bölümleri görünmez", () => {
    render(<PublicProfile page={TIMELINE_PAGE} tab="journey" />);
    expect(screen.getByRole("link", { name: "Yolculuk" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("region", { name: "Yolculuk" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Ürünler" })).not.toBeInTheDocument();
    // Ad ve başlık iki sekmede de görünür.
    expect(screen.getByRole("heading", { level: 1, name: "Ayşe Yılmaz" })).toBeInTheDocument();
  });
});
