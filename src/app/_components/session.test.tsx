// @vitest-environment node
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddProductLink } from "./AddProductLink";
import { SidebarNavForSession } from "./AppSidebar";
import { SignedInOnly } from "./session";

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser }));
// Birim çerezi (T-145) bu testin konusu değil.
vi.mock("@/shared/units/server", () => ({ readUnit: async () => null }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
// Kenar çubuğunun öteki parçaları bu testte çizilmez; yalnız import zinciri kurulur.
vi.mock("@/features/auth/components/UserMenu", () => ({
  UserMenu: () => null,
  GuestLoginLink: () => <a href="/login">Giriş yap</a>,
}));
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
});

describe("Oturuma bağlı parçalar (T-153)", () => {
  it("girişsiz: Ürün ekle, kişisel raflar, Kaydettiklerin ve Son baktıkların çizilmez", async () => {
    getSessionUser.mockResolvedValue(null);

    const nav = await html(await SidebarNavForSession());
    expect(nav).toContain("Vitrin");
    expect(nav).not.toContain("Kaydettiklerin");
    expect(nav).not.toContain("Son baktıkların");

    const top = await html(await AddProductLink());
    expect(top).not.toContain("Ürün ekle");
    expect(top).toContain('href="/login"');
    expect(await SignedInOnly({ children: <p>Kişisel raflar</p> })).toBeNull();
  });

  it("girişli: kayıt olmasa da Kaydettiklerin ve Son baktıkların ile Ürün ekle ve raflar çizilir", async () => {
    getSessionUser.mockResolvedValue({ id: "seed-katilimci" });

    const nav = await html(await SidebarNavForSession());
    expect(nav).toContain('href="/saved"');
    expect(nav).toContain('href="/recent"');

    const add = await html(await AddProductLink());
    expect(add).toContain("Ürün ekle");
    expect(add).toContain('href="/products/new"');
    expect(await html(await SignedInOnly({ children: <p>Kişisel raflar</p> }))).toContain(
      "Kişisel raflar",
    );
  });
});
