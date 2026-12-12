// @vitest-environment node
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROTECTED_PATHS, isProtectedPath } from "@/lib/auth/protected-routes";
import ReviewLayout from "../../../layout";
import PresentPage from "./page";

const { createClient, rpc, requireUser } = vi.hoisted(() => {
  const rpc = vi.fn();
  // Seçki bağlantısı public_selections'tan okunur (T-068); sentetik seçki orada yok.
  const maybeSingle = async () => ({ data: null, error: null });
  const from = () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) });
  const createClient = vi.fn(async () => ({ schema: () => ({ rpc, from }) }));
  return { createClient, rpc, requireUser: vi.fn() };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const PUBLISHED = "5e1ec710-0000-4000-8000-000000000001";
const CLOSED = "5e1ec710-0000-4000-8000-000000000003";
const ARCHIVED = "5e1ec710-0000-4000-8000-000000000004";
const EMPTY = "5e1ec710-0000-4000-8000-000000000005";

async function render(children: ReactNode) {
  const onError = vi.fn();
  const stream = await renderToReadableStream(<ReviewLayout>{children}</ReviewLayout>, { onError });
  await stream.allReady;
  return { html: await new Response(stream).text(), onError };
}

const page = (id: string) => <PresentPage params={Promise.resolve({ id })} />;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "seed-katilimci" });
});

describe("Sahne ekranına erişim (AC-4.2.1-01)", () => {
  it("sunum yolu oturum gerektirir", () => {
    expect(PROTECTED_PATHS).toContain("/review");
    expect(isProtectedPath(`/review/selections/${PUBLISHED}/present`)).toBe(true);
  });

  it("Program Ekibi olmayan kullanıcıya sunum açılmaz", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { html } = await render(page(PUBLISHED));
    expect(html).toContain("Bu sayfa yalnızca Program Ekibine açıktır.");
    expect(html).not.toContain('data-testid="stage"');
  });

  it("Program Ekibine yayındaki seçkinin sunumu açılır", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { html, onError } = await render(page(PUBLISHED));
    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain('data-testid="stage"');
    expect(html).toContain("Demo Day · Aralık");
  });

  it.each([
    ["kapalı", CLOSED, "Kapalı ya da arşivdeki seçkiyle sunum başlatılamaz."],
    ["arşivdeki", ARCHIVED, "Kapalı ya da arşivdeki seçkiyle sunum başlatılamaz."],
    ["ürünsüz", EMPTY, "Seçkide sunulacak, vitrinde yayında bir ürün yok."],
  ])("%s seçkide sunum pasif kalır", async (_, id, reason) => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { html } = await render(page(id));
    expect(html).toContain("Sunum başlatılamıyor");
    expect(html).toContain(reason);
    expect(html).not.toContain('data-testid="stage"');
  });
});
