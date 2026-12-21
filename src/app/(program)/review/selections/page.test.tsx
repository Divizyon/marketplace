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

// Sentetik veri.
const ROW = {
  id: "00000000-0000-4000-8000-0000000000aa",
  title: "Demo Günü seçkisi",
  event_date: "2027-01-15",
  status: "published",
  updated_at: "2026-12-12T09:00:00.123456+00:00",
  product_count: 3,
  unpublished_count: 1,
};

/** Yetki kontrolü (`has_permission`) ve `list_selections` aynı `rpc` taklidinden geçer. */
function respond(permitted: boolean, list: { data: unknown; error: unknown }) {
  rpc.mockImplementation(async (name: string) =>
    name === "list_selections" ? list : { data: permitted, error: null },
  );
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
    respond(true, { data: [], error: null });
    const { html, onError } = await render();

    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain("<h1>Seçkiler</h1>");
    expect(html).toMatch(
      /<a[^>]*href="\/review\/selections"[^>]*>(?:<span[^>]*>)?Seçkiler(?:<\/span>)?(?:<!--.*?-->)*<\/a>/,
    );
    expect(html).toMatch(/<a[^>]*href="\/review\/selections\/new"[^>]*>Yeni seçki<\/a>/);
  });

  it("adresteki filtreler forma, aktif filtrelere ve list_selections çağrısına yansır (AC-4.1.4-02, -03)", async () => {
    respond(true, { data: [], error: null });
    const { html } = await render({
      status: ["archived", "bilinmeyen"],
      q: "İstanbul",
      from: "2027-01-01",
      page: "2",
    });

    expect(html).toContain('aria-label="Seçki filtreleri"');
    expect(html).toMatch(/<input type="checkbox" name="status" checked="" value="archived"\/>/);
    expect(html).toContain("Durum: Arşiv filtresini kaldır");
    expect(html).toContain("Arama: “İstanbul” filtresini kaldır");
    expect(html).not.toContain("bilinmeyen");
    expect(rpc).toHaveBeenCalledWith("list_selections", {
      p_statuses: ["archived"],
      p_from: "2027-01-01",
      p_to: undefined,
      p_q: "İstanbul",
      p_offset: 20,
      p_limit: 21,
    });
    expect(html).not.toContain("<table");
  });

  it("seçkiler tabloda listelenir; 21. satır sonraki sayfa bağlantısını açar (AC-4.1.4-01 · TS-F4.1-022)", async () => {
    const rows = Array.from({ length: 21 }, (_, i) => ({
      ...ROW,
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      title: `Seçki ${i + 1}`,
    }));
    respond(true, { data: rows, error: null });
    const { html } = await render();

    expect(html).toContain("<table");
    // Sayfa 20 satırdır; "Diğer" ilk 5'ten sonrasını gizler (CU-z8r3fee69f), sayfalama bağlantısı dışarıdadır.
    expect(html).toContain("Seçki 5");
    expect(html).not.toContain("Seçki 6<");
    expect(html).not.toContain("Seçki 21");
    expect(html).toContain("Diğer (15)");
    expect(html).toContain("1 ürün artık yayında değil.");
    expect(html).toMatch(/<a[^>]*href="\/review\/selections\?page=2"[^>]*>Sonraki<\/a>/);
  });

  it("liste okunamazsa hata gösterilir; filtreler kullanılabilir kalır", async () => {
    respond(true, { data: null, error: { code: "22023", hint: "invalid_paging" } });
    const { html } = await render();

    expect(html).toContain("Sayfa bilgisi geçersiz. Listeyi ilk sayfadan aç.");
    expect(html).toContain('aria-label="Seçki filtreleri"');
  });
});
