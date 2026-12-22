import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PublicTeam, TeamPeriod, TeamProduct } from "../types";
import { TeamHeader } from "./TeamHeader";
import { TeamMembers } from "./TeamMembers";
import { TeamProducts } from "./TeamProducts";
import { TeamSummary } from "./TeamSummary";
import { TeamTimeline } from "./TeamTimeline";

// Sentetik veri.
const team: PublicTeam = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "cinar-ekibi",
  name: "Çınar Ekibi",
  logo_path: null,
  cover_path: null,
  story: "İlk satır\n<b>ikinci</b> satır",
  is_active: true,
  product_count: 5,
};
const periods: TeamPeriod[] = [
  { id: "d2", name: "2026 Güz", ends_on: "2026-12-31", product_count: 3, member_count: 4 },
  { id: "d1", name: "2025 Bahar", ends_on: "2025-06-30", product_count: 1, member_count: 2 },
];
const no_images = { logo_url: null, cover_url: null };

function product(n: number, archived = false): TeamProduct {
  return {
    id: `p${n}`,
    slug: `urun-${n}`,
    name: `Ürün ${n}`,
    summary: "",
    category: "",
    category_code: "",
    maturity: null,
    archived,
    cover_url: null,
    period: null,
  };
}

describe("TeamHeader", () => {
  it("ad, baş harf logosu, dönemler ve hikâyeyi gösterir (AC-7.3.1-01)", () => {
    const { container } = render(<TeamHeader team={team} images={no_images} periods={periods} />);
    expect(screen.getByRole("heading", { level: 1, name: "Çınar Ekibi" })).toBeInTheDocument();
    expect(screen.getByText("ÇE")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Ekibin dönemleri" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText("Mezun ekip")).toBeNull();
    // Hikâye düz metindir: etiket çalışmaz, yazıldığı gibi görünür (AC-7.3.2-03).
    expect(screen.getByText(/<b>ikinci<\/b> satır/)).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });

  it("programda olmayan ekipte rozet ve son dönem görünür (AC-7.3.3-03)", () => {
    render(
      <TeamHeader team={{ ...team, is_active: false }} images={no_images} periods={periods} />,
    );
    expect(screen.getByText("Mezun ekip")).toBeInTheDocument();
    expect(screen.getByText("Son dönem: 2026 Güz")).toBeInTheDocument();
  });
});

describe("TeamSummary (AC-7.3.3-02)", () => {
  it("toplam, olgunluk dağılımı ve teknolojileri gösterir", () => {
    render(
      <TeamSummary
        product_count={5}
        summary={{
          maturity: [{ code: "beta", label: "Beta", count: 3 }],
          technologies: [{ code: "react", label: "React", count: 4 }],
        }}
      />,
    );
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("Beta: 3")).toBeInTheDocument();
    expect(screen.getByText("React: 4")).toBeInTheDocument();
  });
});

describe("TeamTimeline (AC-7.3.3-01)", () => {
  it("dönemleri ürün ve kişi sayısıyla, dönemsiz ürünleri sonda gösterir", () => {
    render(<TeamTimeline periods={periods} product_count={5} />);
    const rows = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(rows).toEqual([
      "2026 Güz3 ürün · 4 kişi",
      "2025 Bahar1 ürün · 2 kişi",
      "Dönem atanmamış1 ürün",
    ]);
  });

  it("bütün ürünlerin dönemi varsa 'Dönem atanmamış' çıkmaz", () => {
    render(<TeamTimeline periods={periods} product_count={4} />);
    expect(screen.queryByText("Dönem atanmamış")).toBeNull();
  });

  it("hiç dönem yoksa ürünler yine 'Dönem atanmamış' satırında görünür", () => {
    render(<TeamTimeline periods={[]} product_count={2} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Dönem atanmamış2 ürün");
  });
});

describe("TeamMembers (AC-7.3.1-03)", () => {
  it("açık profil bağlantıdır, hesapsız üye düz metindir, kapalılar sayıdır", () => {
    render(
      <TeamMembers
        list={{
          members: [
            { name: "Çağla Örnek", profile_id: "u1", avatar_url: "https://ornek.test/a.png" },
            { name: "Deniz Örnek", profile_id: null, avatar_url: null },
          ],
          hidden_count: 3,
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "Çağla Örnek" })).toHaveAttribute(
      "href",
      "/profiles/u1",
    );
    expect(screen.queryByRole("link", { name: "Deniz Örnek" })).toBeNull();
    expect(screen.getByText("ve 3 ekip üyesi")).toBeInTheDocument();
  });

  it("açık profilde fotoğraf, yoksa ya da açılamazsa robot; hesapsız üyede baş harfler (T-197)", () => {
    render(
      <TeamMembers
        list={{
          members: [
            { name: "Çağla Örnek", profile_id: "u1", avatar_url: "https://ornek.test/a.png" },
            { name: "Ece Örnek", profile_id: "u2", avatar_url: null },
            { name: "Deniz Örnek", profile_id: null, avatar_url: null },
          ],
          hidden_count: 0,
        }}
      />,
    );
    const [photo, robot, guest] = screen.getAllByRole("listitem");
    expect(photo.querySelector("svg")).toBeNull();
    fireEvent.error(screen.getByTestId("member-photo"));
    expect(photo.querySelector("svg")).not.toBeNull();
    expect(robot.querySelector("svg")).not.toBeNull();
    expect(guest.querySelector("svg")).toBeNull();
    expect(guest).toHaveTextContent("DÖ");
  });

  it("hiç açık profil yoksa yalnız sayı yazar", () => {
    render(<TeamMembers list={{ members: [], hidden_count: 4 }} />);
    expect(screen.getByText("4 ekip üyesi")).toBeInTheDocument();
  });
});

describe("TeamProducts (AC-7.3.1-02)", () => {
  it("arşiv rozetini, seçili dönemi ve filtreyi koruyan sayfa adresini çizer", () => {
    render(
      <TeamProducts
        slug="cinar-ekibi"
        query={{ period: "d2", page: 2 }}
        periods={periods}
        page={{ products: [product(1), product(2, true)], has_next_page: true }}
      />,
    );
    expect(screen.getAllByText("Arşiv")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "2026 Güz (3)" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/teams/cinar-ekibi?period=d2",
    );
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/teams/cinar-ekibi?period=d2&page=3",
    );
  });

  it("sonuçların ötesindeki sayfada ilk sayfaya bağlantı verir", () => {
    render(
      <TeamProducts
        slug="cinar-ekibi"
        query={{ period: null, page: 9 }}
        periods={[]}
        page={{ products: [], has_next_page: false }}
      />,
    );
    expect(screen.getByRole("link", { name: "İlk sayfaya dön" })).toHaveAttribute(
      "href",
      "/teams/cinar-ekibi",
    );
  });
});
