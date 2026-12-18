// @vitest-environment node
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROTECTED_PATHS, isProtectedPath } from "@/lib/auth/protected-routes";
import ReviewLayout from "../../../layout";
import { fake_db } from "@/features/selection/__fixtures__/db";
import {
  CODE_ROWS,
  PRODUCT_ROWS,
  PUBLIC_PRODUCT_ROWS,
  SELECTION_ID,
  product_row,
  selection_row,
} from "@/features/selection/__fixtures__/selection";
import PresentPage from "./page";
import PresenterPage from "../presenter/page";

const { db, requireUser } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser, getSessionUser: () => requireUser() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/shared/product-images/signed-urls", () => ({ signStorageKeys: async () => new Map() }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const fake = fake_db();
const permission = (allowed: boolean) => fake.rows("has_permission", allowed);

async function render(children: ReactNode) {
  const onError = vi.fn();
  const stream = await renderToReadableStream(<ReviewLayout>{children}</ReviewLayout>, { onError });
  await stream.allReady;
  return { html: await new Response(stream).text(), onError };
}

const page = (id: string) => <PresentPage params={Promise.resolve({ id })} />;

beforeEach(() => {
  vi.clearAllMocks();
  fake.reset();
  db.current = fake.client;
  fake.rows("get_selection", [selection_row()]);
  fake.rows("list_selection_products", PRODUCT_ROWS);
  fake.rows("selection_products", CODE_ROWS);
  fake.rows("public_products", PUBLIC_PRODUCT_ROWS);
  fake.rows("selection_presentations", []);
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "seed-katilimci" });
});

describe("Sahne ekranına erişim (AC-4.2.1-01)", () => {
  it("sunum yolu oturum gerektirir", () => {
    expect(PROTECTED_PATHS).toContain("/review");
    expect(isProtectedPath(`/review/selections/${SELECTION_ID}/present`)).toBe(true);
  });

  it("Program Ekibi olmayan kullanıcıya sunum açılmaz", async () => {
    permission(false);
    const { html } = await render(page(SELECTION_ID));
    expect(html).toContain("Bu sayfa yalnızca Program Ekibine açıktır.");
    expect(html).not.toContain('data-testid="stage"');
  });

  it("Program Ekibine yayındaki seçkinin sunumu açılır", async () => {
    permission(true);
    const { html, onError } = await render(page(SELECTION_ID));
    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain('data-testid="stage"');
    expect(html).toContain("Demo Day · Aralık");
  });

  it.each([
    ["kapalı", "closed", PRODUCT_ROWS, "Kapalı ya da arşivdeki seçkiyle sunum başlatılamaz."],
    ["arşivdeki", "archived", PRODUCT_ROWS, "Kapalı ya da arşivdeki seçkiyle sunum başlatılamaz."],
    ["ürünsüz", "published", [], "Seçkide sunulacak, vitrinde yayında bir ürün yok."],
    [
      "yalnızca vitrinden kalkmış ürünlü",
      "published",
      [product_row(4, false)],
      "Seçkide sunulacak, vitrinde yayında bir ürün yok.",
    ],
  ])("%s seçkide sunum pasif kalır", async (_, status, products, reason) => {
    permission(true);
    fake.rows("get_selection", [selection_row(status)]);
    fake.rows("list_selection_products", products);
    const { html } = await render(page(SELECTION_ID));
    expect(html).toContain("Sunum başlatılamıyor");
    expect(html).toContain(reason);
    expect(html).not.toContain('data-testid="stage"');
  });
});

describe("Sunucu görünümüne erişim (AC-4.2.4-01)", () => {
  const presenter = (id: string) => <PresenterPage params={Promise.resolve({ id })} />;

  it("yol oturum gerektirir; Program Ekibi olmayana açılmaz", async () => {
    expect(isProtectedPath(`/review/selections/${SELECTION_ID}/presenter`)).toBe(true);
    permission(false);
    const { html } = await render(presenter(SELECTION_ID));
    expect(html).toContain("Bu sayfa yalnızca Program Ekibine açıktır.");
    expect(html).not.toContain("Canlı demo için");
  });

  it("Program Ekibine not ve sahne bilgisiyle açılır", async () => {
    permission(true);
    const { html, onError } = await render(presenter(SELECTION_ID));
    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain("Şu an sahnede");
  });
});
