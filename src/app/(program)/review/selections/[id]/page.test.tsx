// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReviewLayout from "../../layout";
import SelectionPage from "./page";

const { createClient, rpc, maybeSingle, requireUser, notFound } = vi.hoisted(() => {
  const rpc = vi.fn();
  const maybeSingle = vi.fn();
  const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }));
  const createClient = vi.fn(async () => ({ schema: () => ({ rpc, from }) }));
  const requireUser = vi.fn();
  const notFound = vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  });
  return { createClient, rpc, maybeSingle, requireUser, notFound };
});

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ host: "marketplace.divizyon.dev", "x-forwarded-proto": "https" }),
}));
vi.mock("next/navigation", () => ({
  notFound,
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/review/selections/x",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/features/selection/actions", () => ({
  updateSelection: vi.fn(),
  addSelectionProduct: vi.fn(),
  removeSelectionProduct: vi.fn(),
  reorderSelectionProducts: vi.fn(),
  setSelectionProductNote: vi.fn(),
  publishSelection: vi.fn(),
  closeSelection: vi.fn(),
  archiveSelection: vi.fn(),
  unarchiveSelection: vi.fn(),
  getSelectionQrPng: vi.fn(),
  copySelection: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));

const SELECTION_ID = "00000000-0000-4000-8000-0000000000aa";

async function render(id: string, q?: string, skipped?: string) {
  const onError = vi.fn();
  const stream = await renderToReadableStream(
    <ReviewLayout>
      <SelectionPage
        params={Promise.resolve({ id })}
        searchParams={Promise.resolve({ q, skipped })}
      />
    </ReviewLayout>,
    { onError },
  );
  await stream.allReady;
  return { html: await new Response(stream).text(), onError };
}

// Sentetik veri.
const SELECTION_ROW = {
  id: SELECTION_ID,
  title: "Demo Günü seçkisi",
  description: "",
  event_date: "2027-01-15",
  status: "published",
  short_code: "HK2M3N4P",
  updated_at: "2026-12-12T09:00:00.123456+00:00",
  updated_by_name: "Test Kullanıcı",
};
const PRODUCT_ROW = {
  product_id: "00000000-0000-4000-8000-0000000000b1",
  position: 1,
  note: "Açılışta göster",
  name: "Ankara Atlası",
  team_name: "Squad 03",
  maturity: "beta",
  cover_path: null,
  is_public: false,
};

type Reply = { data: unknown; error: unknown };

/** Yetki kontrolü ve seçki okumaları aynı `rpc` taklidinden geçer. */
function respond(replies: Record<string, Reply>) {
  rpc.mockImplementation(async (name: string) => replies[name] ?? { data: true, error: null });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "seed-katilimci" });
  maybeSingle.mockResolvedValue({ data: { short_code: "AB2CD3EF" }, error: null });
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

  it("T-064'ün yönlendirdiği adres bu ekrandır: seçki, ürünleri ve ürün ekleme listesi okunur (AC-4.1.3-01, -06)", async () => {
    respond({
      get_selection: { data: [SELECTION_ROW], error: null },
      list_selection_products: { data: [PRODUCT_ROW], error: null },
      list_selection_candidates: { data: [], error: null },
    });
    const { html, onError } = await render(SELECTION_ID, "İstanbul");

    expect(onError).not.toHaveBeenCalled();
    expect(notFound).not.toHaveBeenCalled();
    expect(html).toContain("Demo Günü seçkisi");
    expect(html).toContain("Açıklama yok");
    expect(html).toContain("Ankara Atlası");
    expect(html).toContain("1 ürün artık yayında değil.");
    expect(rpc).toHaveBeenCalledWith("get_selection", { p_id: SELECTION_ID });
    expect(rpc).toHaveBeenCalledWith("list_selection_products", { p_id: SELECTION_ID });
    expect(rpc).toHaveBeenCalledWith("list_selection_candidates", {
      p_q: "İstanbul",
      p_limit: 20,
      p_offset: 0,
    });
  });

  it("Yayında seçkide kısa bağlantı public_selections'tan okunur; ekranda işaretsiz, QR'da ?via=qr (T-068 · AC-4.1.5-02)", async () => {
    respond({
      get_selection: { data: [SELECTION_ROW], error: null },
      list_selection_products: { data: [PRODUCT_ROW], error: null },
      list_selection_candidates: { data: [], error: null },
    });
    const { html, onError } = await render(SELECTION_ID);

    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain("marketplace.divizyon.dev/s/AB2CD3EF");
    expect(html).not.toContain("via=qr");
    expect(html).toContain("<svg");
    expect(html).toContain("Kapat");
  });

  it("Taslak seçkide kısa bağlantı okunmaz, paylaşım paneli yoktur (T-068 · AC-4.1.5-03)", async () => {
    respond({
      get_selection: { data: [{ ...SELECTION_ROW, status: "draft" }], error: null },
      list_selection_products: { data: [PRODUCT_ROW], error: null },
      list_selection_candidates: { data: [], error: null },
    });
    const { html } = await render(SELECTION_ID);

    expect(maybeSingle).not.toHaveBeenCalled();
    expect(html).not.toContain("/s/AB2CD3EF");
    expect(html).toContain("Yayınla");
  });

  it("her durumda 'Seçkiyi kopyala' vardır; kopyadan gelinen adresteki atlanan ürün sayısı bildirilir (T-070 · AC-4.1.7-01, -02)", async () => {
    respond({
      get_selection: { data: [{ ...SELECTION_ROW, status: "archived" }], error: null },
      list_selection_products: { data: [PRODUCT_ROW], error: null },
      list_selection_candidates: { data: [], error: null },
    });
    const { html, onError } = await render(SELECTION_ID, undefined, "3");

    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain("Seçkiyi kopyala");
    expect(html).toContain("3 ürün yayında olmadığı için kopyalanmadı.");
  });

  it("bozuk atlanan sayısı bildirim göstermez (T-070)", async () => {
    respond({
      get_selection: { data: [{ ...SELECTION_ROW, status: "draft" }], error: null },
      list_selection_products: { data: [PRODUCT_ROW], error: null },
      list_selection_candidates: { data: [], error: null },
    });
    const { html } = await render(SELECTION_ID, undefined, "-1");
    expect(html).not.toContain("kopyalanmadı");
  });

  it("seçki yoksa 404 verir", async () => {
    respond({ get_selection: { data: [], error: null } });
    const { onError } = await render(SELECTION_ID);

    expect(notFound).toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });

  it("seçki okunamazsa hata gösterilir", async () => {
    respond({ get_selection: { data: null, error: { code: "XX000", message: "x" } } });
    const { html } = await render(SELECTION_ID);

    expect(html).toContain("Seçki bilgileri şu an yüklenemedi.");
    expect(notFound).not.toHaveBeenCalled();
  });
});
