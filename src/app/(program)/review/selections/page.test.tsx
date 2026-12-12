// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReviewLayout from "../layout";
import SelectionsPage from "./page";

const { createClient, rpc, requireUser } = vi.hoisted(() => {
  const rpc = vi.fn();
  const createClient = vi.fn(async () => ({ schema: () => ({ rpc }) }));
  const requireUser = vi.fn();
  return { createClient, rpc, requireUser };
});

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));

type Params = { [key: string]: string | string[] | undefined };

async function render(searchParams: Params = {}) {
  const onError = vi.fn();
  const stream = await renderToReadableStream(
    <ReviewLayout>
      <SelectionsPage searchParams={Promise.resolve(searchParams)} />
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

describe("Seçki listesi sayfası (T-067)", () => {
  it("liste yalnızca Program Ekibine açıktır (ADR v8 §4.2)", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { html } = await render();

    expect(html).toContain("Bu sayfa yalnızca Program Ekibine açıktır.");
    expect(html).not.toContain("<h1>Seçkiler</h1>");
    expect(html).not.toContain("Seçki filtreleri");
  });

  it("seçki bölümünün giriş sayfasıdır: menüde yer alır, Yeni seçki T-064 ekranına gider", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { html, onError } = await render();

    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain("<h1>Seçkiler</h1>");
    expect(html).toMatch(/<a href="\/review\/selections">Seçkiler<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/review\/selections\/new"[^>]*>Yeni seçki<\/a>/);
  });

  it("adresteki filtreler forma ve aktif filtrelere yansır; veri bağlanana kadar bilgi kutusu gösterilir", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { html } = await render({ status: ["archived", "bilinmeyen"], q: "İstanbul" });

    expect(html).toContain('aria-label="Seçki filtreleri"');
    expect(html).toMatch(/<input type="checkbox" name="status" checked="" value="archived"\/>/);
    expect(html).toContain("Durum: Arşiv filtresini kaldır");
    expect(html).toContain("Arama: “İstanbul” filtresini kaldır");
    expect(html).not.toContain("bilinmeyen");
    expect(html).toContain("Seçki listesi henüz veritabanına bağlı değil.");
    expect(html).not.toContain("<table");
  });
});
