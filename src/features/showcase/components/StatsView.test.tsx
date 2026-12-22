import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ok } from "@/shared/result";
import type { CatalogStats } from "../catalog";
import type { MissingRow } from "../missing-info";
import { StatsView } from "./StatsView";

// Sentetik veri (repo public).
const stats: CatalogStats = {
  total: 3,
  teams: 2,
  activeCategories: 1,
  inCollections: 0,
  periods: [
    { label: "2025 Güz", count: 2, href: "/?period=p1#urunler" },
    { label: "Dönemsiz", count: 1, muted: true },
  ],
  categories: [{ label: "Web", count: 3 }],
  maturity: [{ label: "Demo", count: 3 }],
  units: [{ label: "Yazılım", count: 3, href: "/?birim=yazilim#urunler" }],
  people: { participants: 12, mentors: 3 },
  topViewed: [{ label: "Ürün A", count: 7, href: "/showcase/a" }],
  topSaved: [{ label: "Ürün B", count: 5, href: "/showcase/b" }],
  topCollected: [],
};

const missing: MissingRow[] = [
  {
    key: "maturity",
    label: "Olgunluğu boş",
    count: 2,
    href: "/review/missing-info?field=maturity",
  },
  { key: "cover", label: "Kapak görseli yok", count: 0, href: "/review/missing-info?field=cover" },
];

describe("StatsView · Eksik bilgiler (K3, T-172)", () => {
  it("yetkisiz ziyaretçide kart hiç çizilmez", () => {
    render(<StatsView stats={stats} missing={null} />);
    expect(screen.queryByText("Eksik bilgiler")).not.toBeInTheDocument();
  });

  it("her satır sayısıyla eksik bilgiler sayfasının ilgili filtresine bağlanır", () => {
    render(<StatsView stats={stats} missing={ok(missing)} />);
    const card = screen.getByRole("region", { name: "Eksik bilgiler" });
    expect(within(card).getByRole("link", { name: /Olgunluğu boş\s*2/ })).toHaveAttribute(
      "href",
      "/review/missing-info?field=maturity",
    );
    expect(within(card).getByRole("link", { name: /Kapak görseli yok\s*0/ })).toHaveAttribute(
      "href",
      "/review/missing-info?field=cover",
    );
    expect(card.querySelector("details")).toBeNull();
  });

  it("kartın notu kapsamı yazar: taslaklar dahil tüm ürünler", () => {
    render(<StatsView stats={stats} missing={ok(missing)} />);
    const card = screen.getByRole("region", { name: "Eksik bilgiler" });
    expect(within(card).getByText(/Taslaklar dahil tüm ürünler/)).toBeInTheDocument();
  });
});

describe("StatsView · Döneme göre (D1)", () => {
  it("dönem sütunları çizilir; dönemli sütun vitrin süzgecine bağlanır, dönemsiz bağlanmaz", () => {
    render(<StatsView stats={stats} />);
    const links = screen.getAllByRole("link", { name: /2025 Güz/, hidden: true });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toHaveAttribute("href", "/?period=p1#urunler");
    expect(screen.queryByRole("link", { name: /Dönemsiz/, hidden: true })).not.toBeInTheDocument();
    expect(screen.queryByText(/Son \d+ ay/)).not.toBeInTheDocument();
  });
});

describe("StatsView · +N kategori (D4)", () => {
  it("toplanan kategoriler açılır satırın içinde durur ve vitrin süzgecine bağlanır", () => {
    const grouped: CatalogStats = {
      ...stats,
      categories: [
        {
          label: "+2 kategori",
          count: 2,
          group: [
            { label: "Video", count: 1, href: "/?category=video#urunler" },
            { label: "Ses ve podcast", count: 1, href: "/?category=audio#urunler" },
          ],
        },
      ],
    };
    const { container } = render(<StatsView stats={grouped} />);
    expect(container.querySelector("details summary")).toHaveTextContent("+2 kategori");
    expect(container.querySelectorAll("details a")).toHaveLength(2);
  });
});

describe("StatsView · Ekip etiketi (D5)", () => {
  it("sayının ekip sayısı olduğunu, kişi sayısı olmadığını açıkça yazar", () => {
    render(<StatsView stats={stats} />);
    expect(screen.getByText("Ürün çıkaran ekip")).toBeInTheDocument();
    expect(screen.getByText("kişi değil, ekip sayısı")).toBeInTheDocument();
  });
});

describe("StatsView · Son 30 günün öne çıkanları (K5)", () => {
  it("görüntülenme varken liste, yokken açıklama gösterir", () => {
    const { rerender } = render(<StatsView stats={stats} />);
    expect(screen.getByText("Son 30 günün öne çıkanları")).toBeInTheDocument();
    expect(screen.queryByText("Son 30 günde görüntülenen ürün yok.")).not.toBeInTheDocument();
    rerender(<StatsView stats={{ ...stats, topViewed: [] }} />);
    expect(screen.getByText("Son 30 günde görüntülenen ürün yok.")).toBeInTheDocument();
  });

  it("T-163: kaydedilenler listelenir, koleksiyona eklenen yoksa açıklama yazar", () => {
    render(<StatsView stats={stats} />);
    const saved = screen.getByRole("table", { name: "Son 30 günde en çok kaydedilenler" });
    expect(within(saved).getByRole("link", { name: "Ürün B" })).toHaveAttribute(
      "href",
      "/showcase/b",
    );
    expect(screen.getByText("Son 30 günde koleksiyona eklenen ürün yok.")).toBeInTheDocument();
  });
});

describe("StatsView · İnsan sayıları (T-163)", () => {
  it("katılımcı, mentor ve ekip sayısını yazar; okunamadıysa kart çizilmez", () => {
    const { rerender } = render(<StatsView stats={stats} />);
    const card = screen.getByRole("region", { name: "İnsan sayıları" });
    expect(
      within(card)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "Katılımcı12ürün ekiplerinde",
      "Mentor3bu ekiplere eşlik eden",
      "Ekip2ürün çıkaran",
    ]);
    rerender(<StatsView stats={{ ...stats, people: null }} />);
    expect(screen.queryByText("İnsan sayıları")).not.toBeInTheDocument();
  });
});
