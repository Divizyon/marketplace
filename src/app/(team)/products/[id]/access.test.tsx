// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProductLinksPage from "./links/page";
import EditProductPage from "./page";
import ProductTeamPage from "./team/page";

const { createClient, from, rpc } = vi.hoisted(() => {
  const rpc = vi.fn();
  const from = vi.fn();
  const createClient = vi.fn(async () => ({ schema: () => ({ from, rpc }) }));
  return { createClient, from, rpc };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ id: "outside-team" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const params = Promise.resolve({ id: PRODUCT_ID });
const productPages = [
  ["ürün düzenleme", () => <EditProductPage params={params} searchParams={Promise.resolve({})} />],
  ["ürün ekibi", () => <ProductTeamPage params={params} />],
  ["ürün bağlantıları", () => <ProductLinksPage params={params} />],
] as const;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Ekip dışı kullanıcının ürün sayfalarına erişimi", () => {
  it.each(productPages)(
    "%s sayfası yetki mesajını ürün verisi okumadan gösterir",
    async (_, page) => {
      rpc.mockResolvedValue({ data: false, error: null });
      const onError = vi.fn();
      const stream = await renderToReadableStream(page(), { onError });
      await stream.allReady;

      const html = await new Response(stream).text();
      expect(onError).not.toHaveBeenCalled();
      expect(html).toContain('role="alert"');
      expect(html).toContain("Bu ürünün ekibinde değilsiniz.");
      expect(rpc).toHaveBeenCalledWith("is_product_member", { p_product_id: PRODUCT_ID });
      expect(from).not.toHaveBeenCalled();
    },
  );

  it.each(productPages)(
    "%s sayfası RPC hatasını üyelik reddi olarak göstermez",
    async (_, page) => {
      rpc.mockResolvedValue({ data: null, error: { message: "bağlantı yok" } });
      const onError = vi.fn();
      const stream = await renderToReadableStream(page(), { onError });
      await stream.allReady;

      const html = await new Response(stream).text();
      expect(onError).toHaveBeenCalledOnce();
      expect(onError.mock.calls[0][0]).toMatchObject({
        message: "Üyelik kontrolü yapılamadı: bağlantı yok",
      });
      expect(html).not.toContain("Bu ürünün ekibinde değilsiniz.");
      expect(from).not.toHaveBeenCalled();
    },
  );
});
