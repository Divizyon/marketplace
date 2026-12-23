// @vitest-environment node
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddProductLink } from "./AddProductLink";
import { AppSidebar, SidebarNavForSession } from "./AppSidebar";
import { SignedInOnly } from "./session";
import { TopBar } from "./TopBar";

const { getSessionUser, canViewProgramPanel, nav } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  canViewProgramPanel: vi.fn(),
  nav: { pathname: "/" },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser }));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel }));
vi.mock("@/features/auth/actions", () => ({ signOut: vi.fn() }));
vi.mock("@/features/auth/queries", () => ({
  getAccount: async () => ({ name: "Ayşe Kaya", photo_url: null }),
}));
// Birim çerezi (T-145) bu testin konusu değil.
vi.mock("@/shared/units/server", () => ({ readUnit: async () => null }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
}));
// Kenar çubuğunun öteki parçaları bu testte çizilmez; yalnız import zinciri kurulur.
vi.mock("@/features/participant-profile/queries", () => ({ hasPublicProfile: async () => false }));
vi.mock("@/features/showcase/components/SiteSearch", () => ({
  SiteSearch: () => null,
  SiteSearchFallback: () => null,
}));

async function html(node: ReactNode) {
  const stream = await renderToReadableStream(node);
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  vi.clearAllMocks();
  canViewProgramPanel.mockResolvedValue(false);
  nav.pathname = "/";
});

describe("Oturuma bağlı parçalar (T-153)", () => {
  it("girişsiz: Ürün ekle, kişisel raflar, Kaydettiklerin ve Son baktıkların çizilmez", async () => {
    getSessionUser.mockResolvedValue(null);

    const nav = await html(await SidebarNavForSession());
    expect(nav).toContain("Vitrin");
    expect(nav).not.toContain("Kaydettiklerin");
    expect(nav).not.toContain("Son baktıkların");

    expect(await AddProductLink()).toBeNull();
    expect(await SignedInOnly({ children: <p>Kişisel raflar</p> })).toBeNull();
  });

  it("girişli: kayıt olmasa da Kaydettiklerin ve Son baktıkların ile Ürün ekle ve raflar çizilir", async () => {
    getSessionUser.mockResolvedValue({ id: "seed-katilimci" });

    const nav = await html(await SidebarNavForSession());
    expect(nav).toContain('href="/saved"');
    expect(nav).toContain('href="/recent"');

    const add = await html(await AddProductLink());
    expect(add).toContain('aria-label="Ürün ekle"');
    expect(add).toContain('href="/products/new"');
    expect(await html(await SignedInOnly({ children: <p>Kişisel raflar</p> }))).toContain(
      "Kişisel raflar",
    );
  });
});

describe("Üst çubuğun sağı ve Ürün ekle (T-204)", () => {
  it("katılımcı: Ürün ekle hesap düğmesinin solunda, Giriş yap yok", async () => {
    getSessionUser.mockResolvedValue({ id: "seed-katilimci", email: "ayse@example.com" });
    const sidebar = await html(<AppSidebar />);
    expect(sidebar).not.toContain('href="/products/new"');
    const top = await html(<TopBar />);
    expect(top.match(/href="\/products\/new"/g)).toHaveLength(1);
    expect(top).toContain("Ürün ekle");
    expect(top).toContain("Ayşe");
    expect(top.indexOf("Ürün ekle")).toBeLessThan(top.indexOf("Ayşe"));
    expect(top).toContain('aria-expanded="false"');
    expect(top).not.toContain("ayse@example.com");
    expect(top).not.toContain('href="/login"');
  });

  it("Program Ekibi: hesap düğmesi var, Ürün ekle çizilmez", async () => {
    getSessionUser.mockResolvedValue({ id: "seed-program", email: "program@example.com" });
    canViewProgramPanel.mockResolvedValue(true);
    const top = await html(<TopBar />);
    expect(top).toContain("Ayşe");
    expect(top).not.toContain("Ürün ekle");
  });

  it("ziyaretçi: Giriş yap çizilir, yetki sorgusu yapılmaz", async () => {
    getSessionUser.mockResolvedValue(null);
    const top = await html(<TopBar />);
    expect(top).toContain('href="/login"');
    expect(top).not.toContain("Ürün ekle");
    expect(canViewProgramPanel).not.toHaveBeenCalled();
  });
});

describe("Program Ekibi kenar çubuğu", () => {
  it("/review altında panel menüsü, vitrinde eski menü çizilir", async () => {
    getSessionUser.mockResolvedValue({ id: "seed-program" });
    canViewProgramPanel.mockResolvedValue(true);

    nav.pathname = "/review/teams";
    const panel = await html(await SidebarNavForSession());
    expect(panel).toContain("Marketplace&#x27;i keşfet");
    expect(panel).toContain('href="/review/past-products"');
    expect(panel).not.toContain('href="/categories"');

    nav.pathname = "/";
    const showcase = await html(await SidebarNavForSession());
    expect(showcase).toContain('href="/categories"');
    expect(showcase).toContain('href="/saved"');
    expect(showcase).toContain("İnceleme paneline dön");
    expect(showcase).toContain('href="/review"');
    expect(showcase).not.toContain("Marketplace&#x27;i keşfet");
  });

  it("yetkisi olmayana /review altında da panel menüsü çizilmez", async () => {
    getSessionUser.mockResolvedValue({ id: "seed-katilimci" });
    nav.pathname = "/review";
    const menu = await html(await SidebarNavForSession());
    expect(menu).toContain('href="/categories"');
    expect(menu).not.toContain('href="/review');
  });
});
