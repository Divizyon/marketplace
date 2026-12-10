import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { MyProduct } from "../types";
import { MyProductsList } from "./MyProductsList";

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
const base: MyProduct = {
  id: "00000000-0000-0000-0000-000000000001",
  name: "Örnek Ürün",
  category: "Web",
  cover_url: null,
  status: "published",
  updated_at: "2026-12-01T09:00:00Z",
  isRejected: false,
  hasPendingRevision: false,
};

const row = () => within(screen.getByRole("link", { name: /Örnek Ürün|Adsız/ }));

const view = (items: MyProduct[], over = {}) =>
  render(
    <MyProductsList
      items={items}
      total={items.length}
      status={null}
      page={1}
      canCreate
      {...over}
    />,
  );

describe("MyProductsList", () => {
  it("ad, kategori, durum rozeti, tarih ve /products/[id] linkini gösterir (AC-01, AC-05)", () => {
    view([base]);
    const item = screen.getByRole("link", { name: /Örnek Ürün/ });
    expect(item).toHaveAttribute("href", `/products/${base.id}`);
    expect(within(item).getByText("Web", { exact: false })).toBeInTheDocument();
    expect(within(item).getByText("Yayında")).toBeInTheDocument();
    expect(within(item).getByText(/1 Ara 2026/)).toBeInTheDocument();
    expect(screen.queryByText("Geri Çevrildi")).not.toBeInTheDocument();
    expect(screen.queryByText("Güncelleme incelemede")).not.toBeInTheDocument();
  });

  it("kapaklı ürün küçük görseli gösterir, yer tutucu çıkmaz (AC-01)", () => {
    const { container } = view([{ ...base, cover_url: "https://example.test/signed/cover.jpg" }]);
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "https://example.test/signed/cover.jpg",
    );
    expect(screen.queryByTestId("cover-placeholder")).not.toBeInTheDocument();
  });

  it("kapaksız ürün sabit boyutlu yer tutucu gösterir, görsel çıkmaz (AC-01)", () => {
    const { container } = view([{ ...base, status: "draft" }]);
    expect(screen.getByTestId("cover-placeholder")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("kategori okunur adla görünür, iç kodla değil (AC-01)", () => {
    view([{ ...base, category: "Diğer" }]);
    expect(row().getByText("Diğer", { exact: false })).toBeInTheDocument();
    expect(row().queryByText("other", { exact: false })).not.toBeInTheDocument();
  });

  it("geri çevrilen ürün Taslak rozeti ve Geri Çevrildi etiketiyle çıkar (AC-02)", () => {
    view([{ ...base, status: "draft", isRejected: true }]);
    expect(row().getByText("Taslak")).toBeInTheDocument();
    expect(row().getByText("Geri Çevrildi")).toBeInTheDocument();
  });

  it("bekleyen revizyon ayrı rozet olarak gösterilir (AC-03)", () => {
    view([{ ...base, hasPendingRevision: true }]);
    expect(row().getByText("Yayında")).toBeInTheDocument();
    expect(row().getByText("Güncelleme incelemede")).toBeInTheDocument();
  });

  it("yayındaki üründe ürün adıyla açıklanan 'Güncelle' bağlantısı çıkar (T-006)", () => {
    view([base]);
    const update = screen.getByRole("link", { name: "Güncelle" });
    expect(update).toHaveAttribute("href", `/products/${base.id}`);
    expect(update).toHaveAccessibleDescription("Örnek Ürün");
    // Kart bağlantısı aynı kalır.
    expect(screen.getByRole("link", { name: /Örnek Ürün/ })).toHaveAttribute(
      "href",
      `/products/${base.id}`,
    );
  });

  it.each(["draft", "pending_review", "unpublished", "archived"] as const)(
    "%s üründe 'Güncelle' bağlantısı yok",
    (status) => {
      view([{ ...base, status }]);
      expect(screen.queryByRole("link", { name: "Güncelle" })).not.toBeInTheDocument();
    },
  );

  it("5 durum filtresi URL linkidir (AC-04)", () => {
    view([base]);
    const nav = screen.getByRole("navigation", { name: "Durum filtresi" });
    expect(within(nav).getAllByRole("link")).toHaveLength(6);
    expect(within(nav).getByRole("link", { name: "Arşivlendi" })).toHaveAttribute(
      "href",
      "/products?durum=archived",
    );
  });

  it("20'yi aşınca sayfalama linkleri çıkar, durum filtresini korur (AC-04)", () => {
    render(<MyProductsList items={[base]} total={45} status="published" page={2} canCreate />);
    expect(screen.getByText("Sayfa 2 / 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/products?durum=published",
    );
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/products?durum=published&sayfa=3",
    );
  });

  it("tek sayfada sayfalama göstermez", () => {
    view([base]);
    expect(screen.queryByRole("navigation", { name: "Sayfalama" })).not.toBeInTheDocument();
  });

  it("hiç ürün yoksa mesaj ve Yeni Ürün Oluştur butonu çıkar (AC-05)", () => {
    view([]);
    expect(screen.getByText("Henüz bir ürününüz yok")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Yeni Ürün Oluştur" })).toHaveAttribute(
      "href",
      "/products/new",
    );
  });

  it("filtre sonucu boşsa 'Henüz bir ürününüz yok' demez", () => {
    view([], { status: "archived" });
    expect(screen.queryByText("Henüz bir ürününüz yok")).not.toBeInTheDocument();
    expect(screen.getByText("Bu filtreyle ürün bulunamadı.")).toBeInTheDocument();
  });

  it("canCreate=false iken boş ekranda Yeni Ürün Oluştur bağlantısı yok (AC-1.1.1-09)", () => {
    view([], { canCreate: false });
    expect(screen.getByText("Henüz bir ürününüz yok")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Yeni Ürün Oluştur" })).not.toBeInTheDocument();
  });

  it("canCreate=true iken boş ekranda tek bir Yeni Ürün Oluştur bağlantısı var (AC-1.1.1-09)", () => {
    view([], { canCreate: true });
    expect(screen.getAllByRole("link", { name: "Yeni Ürün Oluştur" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Yeni Ürün Oluştur" })).toHaveAttribute(
      "href",
      "/products/new",
    );
  });
  it("dolu listede canCreate=true iken tek bir Yeni Ürün Oluştur bağlantısı var (AC-1.1.1-09)", () => {
    view([base], { canCreate: true });
    const links = screen.getAllByRole("link", { name: "Yeni Ürün Oluştur" });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/products/new");
  });

  it("dolu listede canCreate=false iken Yeni Ürün Oluştur bağlantısı yok (AC-1.1.1-09)", () => {
    view([base], { canCreate: false });
    expect(screen.queryByRole("link", { name: "Yeni Ürün Oluştur" })).not.toBeInTheDocument();
  });

  it.each([
    ["boş liste", [] as MyProduct[], {}],
    ["dolu liste", [base], {}],
    ["boş filtre sonucu", [] as MyProduct[], { status: "archived" }],
    ["çok sayfalı liste", [base], { total: 45, page: 2 }],
  ])("%s: en fazla bir Yeni Ürün Oluştur bağlantısı (AC-1.1.1-09)", (_, items, over) => {
    for (const canCreate of [true, false]) {
      const { unmount } = view(items, { ...over, canCreate });
      expect(
        screen.queryAllByRole("link", { name: "Yeni Ürün Oluştur" }).length,
      ).toBeLessThanOrEqual(1);
      unmount();
    }
  });
});

describe("MyProductsList · silme bildirimi (AC-1.1.4-03)", () => {
  it("deleted iken başarı bildirimi gösterir; listeyi bozmaz", () => {
    view([base], { deleted: true });
    expect(screen.getByRole("status")).toHaveTextContent("Taslak silindi.");
    expect(screen.getByRole("link", { name: /Örnek Ürün/ })).toBeInTheDocument();
  });

  it("silinen tek ürünün ardından boş ekranda da bildirimi gösterir", () => {
    view([], { deleted: true });
    expect(screen.getByRole("status")).toHaveTextContent("Taslak silindi.");
    expect(screen.getByText("Henüz bir ürününüz yok")).toBeInTheDocument();
  });

  it("deleted yokken bildirim çıkmaz", () => {
    view([base]);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
