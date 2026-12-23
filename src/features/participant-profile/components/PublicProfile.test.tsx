// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ProfileProductCard, PublicProfilePage } from "../public-profile";
import { NO_PRODUCTS_TEXT } from "./ProfileProducts";
import { PublicProfile } from "./PublicProfile";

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
  unit: "animasyon",
  collections: [],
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
          icon_url: null,
          first_published_at: "2026-03-01T09:00:00Z",
          maturity_steps: [],
          role_changes: [],
        },
      ],
    },
  ],
};

describe("PublicProfile (T-111 · AC-7.1.1)", () => {
  it("ad, bilgi satırı ve Hakkında kartı (tanıtım, birim, dönem)", () => {
    render(<PublicProfile page={PAGE} />);
    expect(screen.getByRole("heading", { level: 1, name: "Ayşe Yılmaz" })).toBeInTheDocument();
    expect(
      screen.getByText("Ön yüz geliştirici · Animasyon birimi · 2026 Bahar dönemi"),
    ).toBeInTheDocument();
    const about = screen.getByRole("region", { name: "Hakkında" });
    expect(about).toHaveTextContent("Kısa tanıtım metni.");
    expect(within(about).getByText("Animasyon")).toBeInTheDocument();
    expect(within(about).getByText("2026 Bahar")).toBeInTheDocument();
  });

  it("tanıtım, birim ve dönem yoksa Hakkında kartı çizilmez", () => {
    render(
      <PublicProfile
        page={{ ...PAGE, unit: null, periods: [], profile: { ...PAGE.profile, bio: null } }}
      />,
    );
    expect(screen.queryByRole("region", { name: "Hakkında" })).not.toBeInTheDocument();
  });

  it("sayılar: ürün, koleksiyon, dönem; dönemlerini gizleyende dönem sayısı yok", () => {
    const { unmount } = render(<PublicProfile page={PAGE} />);
    const counts = () =>
      within(screen.getByRole("list", { name: "Sayılarla" }))
        .getAllByRole("listitem")
        .map((li) => li.textContent);
    expect(counts()).toEqual(["3 ürün", "0 koleksiyon", "1 dönem"]);
    unmount();
    render(
      <PublicProfile
        page={{ ...PAGE, periods: [], profile: { ...PAGE.profile, show_periods: false } }}
      />,
    );
    expect(counts()).toEqual(["3 ürün", "0 koleksiyon"]);
  });

  it("öne çıkanlar ayrı bölümde; arşivlenen ürün sonda 'Arşiv' rozetiyle, rolüyle (AC-7.1.1-04)", () => {
    render(<PublicProfile page={PAGE} />);
    const featured = screen.getByRole("region", { name: "Öne çıkan" });
    expect(within(featured).getByRole("link")).toHaveAttribute("href", "/showcase/urun-f");

    const products = screen.getByRole("region", { name: "Diğer ürünler" });
    const items = within(products).getAllByRole("listitem");
    expect(items.map((li) => within(li).getByRole("heading").textContent)).toEqual([
      "Ürün a",
      "Ürün z",
    ]);
    expect(within(items[1]).getByText("Arşiv")).toBeInTheDocument();
    expect(within(items[1]).getByText("Backend")).toBeInTheDocument();
    expect(within(items[0]).queryByText("Arşiv")).not.toBeInTheDocument();
  });

  it("öne çıkan yoksa tek liste 'Ürünler' başlığıyla", () => {
    render(<PublicProfile page={{ ...PAGE, featured: [] }} />);
    expect(screen.getByRole("region", { name: "Ürünler" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Öne çıkan" })).not.toBeInTheDocument();
  });

  it("ürünü yoksa boş durum metni; öne çıkan bölümü çizilmez", () => {
    render(
      <PublicProfile page={{ ...PAGE, featured: [], products: [], archived: [], periods: [] }} />,
    );
    expect(screen.getByText(NO_PRODUCTS_TEXT)).toBeInTheDocument();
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

describe("PublicProfile · işlemler (T-194)", () => {
  const OPEN_PAGE: PublicProfilePage = {
    ...PAGE,
    profile: { ...PAGE.profile, accepts_contact_requests: true },
  };

  it("ziyaretçi Paylaş ve iletişim düğmesini görür; form düğmeyle açılır", async () => {
    render(<PublicProfile page={OPEN_PAGE} contact_action={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Paylaş" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Mesajın")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "İletişim isteği gönder" }));
    const dialog = screen.getByRole("dialog", { name: "İletişime geç" });
    expect(within(dialog).getByLabelText("Mesajın")).toBeInTheDocument();
  });

  it("iletişim isteği kapalıysa düğme yok", () => {
    render(<PublicProfile page={PAGE} contact_action={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "İletişim isteği gönder" })).toBeNull();
  });

  it("profil sahibi iletişim yerine Profili düzenle görür", () => {
    render(<PublicProfile page={OPEN_PAGE} is_owner contact_action={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Profili düzenle" })).toHaveAttribute(
      "href",
      "/profile/settings",
    );
    expect(screen.queryByRole("button", { name: "İletişim isteği gönder" })).toBeNull();
  });
});

describe("PublicProfile · sekmeler (T-112, T-194)", () => {
  const PROFILE_HREF = "/participants/00000000-0000-4000-8000-000000000001";
  const COLLECTION_PAGE: PublicProfilePage = {
    ...TIMELINE_PAGE,
    collections: [
      {
        id: "c1",
        slug: "kisa-metraj",
        title: "Kısa Metraj",
        cover_url: null,
        product_count: 8,
        product_names: ["Ürün a", "Ürün f"],
      },
    ],
  };

  it("yalnız Ürünler varsa sekme çubuğu yok; öteki sekmelerin adresi Ürünler'i açar", () => {
    const { rerender } = render(<PublicProfile page={PAGE} tab="journey" />);
    expect(screen.queryByRole("navigation", { name: "Profil bölümleri" })).toBeNull();
    expect(screen.getByRole("region", { name: "Diğer ürünler" })).toBeInTheDocument();
    rerender(<PublicProfile page={PAGE} tab="collections" />);
    expect(screen.getByRole("region", { name: "Diğer ürünler" })).toBeInTheDocument();
  });

  it("sekmeler sırasıyla, adresleriyle; koleksiyonu olmayanda Koleksiyonlar yok", () => {
    const { rerender } = render(<PublicProfile page={COLLECTION_PAGE} />);
    const tabs = () =>
      within(screen.getByRole("navigation", { name: "Profil bölümleri" }))
        .getAllByRole("link")
        .map((a) => [a.textContent, a.getAttribute("href")]);
    expect(tabs()).toEqual([
      ["Ürünler", PROFILE_HREF],
      ["Koleksiyonlar", `${PROFILE_HREF}?tab=collections`],
      ["Yolculuk", `${PROFILE_HREF}?tab=journey`],
    ]);
    expect(screen.getByRole("link", { name: "Ürünler" })).toHaveAttribute("aria-current", "page");
    rerender(<PublicProfile page={TIMELINE_PAGE} />);
    expect(tabs().map(([label]) => label)).toEqual(["Ürünler", "Yolculuk"]);
  });

  it("Koleksiyonlar sekmesi afişi, ürün sayısını ve kişinin ürünlerini gösterir", () => {
    render(<PublicProfile page={COLLECTION_PAGE} tab="collections" />);
    const section = screen.getByRole("region", { name: "Ürünlerinin yer aldığı koleksiyonlar" });
    const link = within(section).getByRole("link");
    expect(link).toHaveAttribute("href", "/collections/kisa-metraj");
    expect(link).toHaveTextContent("8 ürün");
    expect(within(section).getByText("Ürün a, Ürün f", { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Diğer ürünler" })).not.toBeInTheDocument();
  });

  it("Yolculuk sekmesinde çizelge görünür, ürün listesi görünmez", () => {
    render(<PublicProfile page={TIMELINE_PAGE} tab="journey" />);
    expect(screen.getByRole("region", { name: "Yolculuk" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Diğer ürünler" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Ayşe Yılmaz" })).toBeInTheDocument();
  });
});
