// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateMetadata as reviewMetadata } from "./(program)/review/[id]/page";
import { generateMetadata as linksMetadata } from "./(team)/products/[id]/links/page";
import { generateMetadata as editMetadata } from "./(team)/products/[id]/page";
import { generateMetadata as teamMetadata } from "./(team)/products/[id]/team/page";
import { metadata as notFoundMetadata } from "./not-found";

/**
 * T-005 · TS-F1.1-051: Content Suspense içinde çalıştığı için sekme başlığı ondan önce gönderilir.
 * Ürün bulunamadığında generateMetadata da notFound() çağırmalı; aksi hâlde 404'te başlık sayfanın
 * adıyla kalır. Yetkisiz kullanıcı ise 404'e değil, bugünkü yetki mesajına düşmeli.
 */

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  isProductMember: vi.fn(),
  isProgramTeam: vi.fn(),
  getProductForEdit: vi.fn(),
  getProductTeam: vi.fn(),
  getProductLinksForEdit: vi.fn(),
  getReviewPreview: vi.fn(),
}));

const NOT_FOUND = "NEXT_NOT_FOUND_TEST";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  notFound: () => {
    throw new Error(NOT_FOUND);
  },
}));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/auth/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/permissions")>()),
  isProductMember: mocks.isProductMember,
  isProgramTeam: mocks.isProgramTeam,
}));
vi.mock("@/features/product-submission/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/product-submission/queries")>()),
  getProductForEdit: mocks.getProductForEdit,
}));
vi.mock("@/features/product-submission/team-queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/product-submission/team-queries")>()),
  getProductTeam: mocks.getProductTeam,
}));
vi.mock("@/features/product-submission/links-queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/product-submission/links-queries")>()),
  getProductLinksForEdit: mocks.getProductLinksForEdit,
}));
vi.mock("@/features/review/preview/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/review/preview/queries")>()),
  getReviewPreview: mocks.getReviewPreview,
}));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const params = () => Promise.resolve({ id: PRODUCT_ID });
const notFoundResult = { ok: true, data: { kind: "not_found" } };
const foundResult = { ok: true, data: { kind: "found" } };
const errorResult = { ok: false, error: "Okunamadı." };

const productPages = [
  {
    name: "ürün düzenleme",
    title: "Ürünü düzenle",
    loader: mocks.getProductForEdit,
    run: () => editMetadata({ params: params(), searchParams: Promise.resolve({}) }),
  },
  {
    name: "ürün ekibi",
    title: "Ürün ekibi",
    loader: mocks.getProductTeam,
    run: () => teamMetadata({ params: params() }),
  },
  {
    name: "ürün bağlantıları",
    title: "Bağlantılar ve tanıtım videosu",
    loader: mocks.getProductLinksForEdit,
    run: () => linksMetadata({ params: params() }),
  },
] as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireUser.mockResolvedValue({ id: "member" });
  mocks.isProductMember.mockResolvedValue(true);
  mocks.isProgramTeam.mockResolvedValue(true);
});

describe("Ortak 404 sayfası", () => {
  it("sekme başlığı 'Sayfa bulunamadı'", () => {
    expect(notFoundMetadata.title).toBe("Sayfa bulunamadı");
  });
});

describe.each(productPages)("$name sayfasının sekme başlığı", ({ title, loader, run }) => {
  it("ürün bulunamazsa notFound() çağırır", async () => {
    loader.mockResolvedValue(notFoundResult);
    await expect(run()).rejects.toThrow(NOT_FOUND);
  });

  it("ürün varsa sayfanın başlığını döndürür", async () => {
    loader.mockResolvedValue(foundResult);
    await expect(run()).resolves.toEqual({ title });
  });

  it("okuma hatasında 404 vermez, sayfanın başlığını döndürür", async () => {
    loader.mockResolvedValue(errorResult);
    await expect(run()).resolves.toEqual({ title });
  });

  it("ekip dışı kullanıcıda ürünü okumadan sayfanın başlığını döndürür", async () => {
    mocks.isProductMember.mockResolvedValue(false);
    await expect(run()).resolves.toEqual({ title });
    expect(loader).not.toHaveBeenCalled();
  });

  it("oturum yönlendirmesini (requireUser) aynen yükseltir", async () => {
    mocks.requireUser.mockRejectedValue(new Error("NEXT_REDIRECT_TEST"));
    await expect(run()).rejects.toThrow("NEXT_REDIRECT_TEST");
    expect(loader).not.toHaveBeenCalled();
  });
});

describe("İnceleme önizlemesi sayfasının sekme başlığı", () => {
  const run = () => reviewMetadata({ params: params() });
  const METADATA = { title: "İnceleme önizlemesi", robots: { index: false } };

  it("ürün bulunamazsa notFound() çağırır", async () => {
    mocks.getReviewPreview.mockResolvedValue(notFoundResult);
    await expect(run()).rejects.toThrow(NOT_FOUND);
  });

  it("ürün varsa başlığı ve noindex'i döndürür", async () => {
    mocks.getReviewPreview.mockResolvedValue(foundResult);
    await expect(run()).resolves.toEqual(METADATA);
  });

  it("Program Ekibi olmayan kullanıcıda önizlemeyi okumadan başlığı döndürür", async () => {
    mocks.isProgramTeam.mockResolvedValue(false);
    await expect(run()).resolves.toEqual(METADATA);
    expect(mocks.getReviewPreview).not.toHaveBeenCalled();
  });
});
