// @vitest-environment node
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReviewPreviewPage from "./[id]/page";
import ReviewLayout from "./layout";
import MissingInfoPage from "./missing-info/page";
import ReviewQueuePage from "./page";
import PublishedProductsPage from "./published/page";

const { createClient, from, rpc, requireUser } = vi.hoisted(() => {
  const rpc = vi.fn();
  const from = vi.fn();
  const createClient = vi.fn(async () => ({ schema: () => ({ from, rpc }) }));
  const requireUser = vi.fn();
  return { createClient, from, rpc, requireUser };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));

const MESSAGE = "Bu sayfa yalnızca Program Ekibine açıktır.";
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const reviewPages = [
  ["inceleme kuyruğu", () => <ReviewQueuePage searchParams={Promise.resolve({})} />],
  ["inceleme önizlemesi", () => <ReviewPreviewPage params={Promise.resolve({ id: PRODUCT_ID })} />],
  ["yayındaki ürünler", () => <PublishedProductsPage searchParams={Promise.resolve({})} />],
  ["eksik bilgiler", () => <MissingInfoPage searchParams={Promise.resolve({})} />],
] as const;

async function render(children: ReactNode) {
  const onError = vi.fn();
  const stream = await renderToReadableStream(<ReviewLayout>{children}</ReviewLayout>, {
    onError,
  });
  await stream.allReady;
  return { html: await new Response(stream).text(), onError };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "seed-katilimci" });
});

describe("Program Ekibi olmayan kullanıcının inceleme sayfalarına erişimi (TS-F2.1-002)", () => {
  it.each(reviewPages)(
    "%s: erişim mesajı gösterilir, sayfa render edilmez ve veri okunmaz (AC-2.1.1-01)",
    async (_, page) => {
      rpc.mockResolvedValue({ data: false, error: null });
      const { html, onError } = await render(page());

      expect(onError).not.toHaveBeenCalled();
      expect(html).toContain('role="alert"');
      expect(html).toContain(MESSAGE);
      expect(html).not.toContain("İnceleme paneli");
      expect(rpc).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledWith("has_permission", {
        p_app: "marketplace",
        p_resource: "products",
        p_action: "read",
      });
      expect(from).not.toHaveBeenCalled();
    },
  );

  it.each(reviewPages)(
    "%s: yetki sorgusu hatası yetki reddi gibi gösterilmez, hata yükselir",
    async (_, page) => {
      rpc.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
      const { html, onError } = await render(page());

      expect(onError).toHaveBeenCalledOnce();
      expect(onError.mock.calls[0][0]).toMatchObject({
        message: "Yetki kontrolü yapılamadı: bağlantı yok",
      });
      expect(html).not.toContain(MESSAGE);
      expect(from).not.toHaveBeenCalled();
    },
  );

  it("Program Ekibi üyesine gezinme ve sayfa içeriği açılır", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { html, onError } = await render(<p>Sayfa içeriği</p>);

    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain('aria-label="İnceleme paneli"');
    expect(html).toContain("Sayfa içeriği");
    expect(html).not.toContain(MESSAGE);
  });

  it("girişsiz ziyaretçi yine /login'e yönlendirilir; yetki sorgusu yapılmaz", async () => {
    const { redirect } = await import("next/navigation");
    requireUser.mockImplementation(async () => redirect("/login"));
    const { html, onError } = await render(<p>Sayfa içeriği</p>);

    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0][0]).toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT"),
    });
    expect(onError.mock.calls[0][0].digest).toContain("/login");
    expect(rpc).not.toHaveBeenCalled();
    expect(html).not.toContain(MESSAGE);
    expect(html).not.toContain("Sayfa içeriği");
  });
});
