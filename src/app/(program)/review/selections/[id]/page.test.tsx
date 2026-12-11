// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReviewLayout from "../../layout";
import SelectionPage from "./page";

const { createClient, rpc, requireUser, notFound } = vi.hoisted(() => {
  const rpc = vi.fn();
  const createClient = vi.fn(async () => ({ schema: () => ({ rpc }) }));
  const requireUser = vi.fn();
  const notFound = vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  });
  return { createClient, rpc, requireUser, notFound };
});

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));

const SELECTION_ID = "00000000-0000-4000-8000-0000000000aa";

async function render(id: string) {
  const onError = vi.fn();
  const stream = await renderToReadableStream(
    <ReviewLayout>
      <SelectionPage params={Promise.resolve({ id })} />
    </ReviewLayout>,
    { onError },
  );
  await stream.allReady;
  return { html: await new Response(stream).text(), onError };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "seed-katilimci" });
});

describe("Seçki detay ekranı (T-066)", () => {
  it("Program Ekibi olmayan kullanıcı yetki hatası görür", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { html } = await render(SELECTION_ID);

    expect(html).toContain("Bu sayfa yalnızca Program Ekibine açıktır.");
    expect(html).not.toContain("<h1>Seçki</h1>");
  });

  it("geçersiz seçki adresi 404 verir", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { onError } = await render("123");

    expect(notFound).toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });

  it("T-064'ün yönlendirdiği adres bu ekrandır; veri bağlanana kadar bilgi kutusu gösterilir", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { html, onError } = await render(SELECTION_ID);

    expect(onError).not.toHaveBeenCalled();
    expect(notFound).not.toHaveBeenCalled();
    expect(html).toContain("Seçki verisi henüz veritabanına bağlı değil.");
  });
});
