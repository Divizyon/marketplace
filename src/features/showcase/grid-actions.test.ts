import { beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/shared/result";
import { load_showcase_grid } from "./grid-actions";
import { listProductPeriods } from "./periods";
import {
  fetchPublishedRows,
  listPublicCoverUrls,
  listShowcaseFilterOptions,
  type PublishedRow,
} from "./queries";
import type { FilterOptions } from "./types";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("./queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./queries")>()),
  fetchPublishedRows: vi.fn(),
  listPublicCoverUrls: vi.fn(),
  listShowcaseFilterOptions: vi.fn(),
}));
vi.mock("./periods", () => ({ listProductPeriods: vi.fn() }));

const rows = vi.mocked(fetchPublishedRows);
const covers = vi.mocked(listPublicCoverUrls);
const options = vi.mocked(listShowcaseFilterOptions);
const periods = vi.mocked(listProductPeriods);
const PERIOD = { name: "2026 Güz", href: "/?period=d1" };

const OPTIONS: FilterOptions = {
  category: [
    { value: "web", label: "Web" },
    { value: "mobile", label: "Mobil" },
  ],
  maturity: [],
  platform: [{ value: "ios", label: "iOS" }],
  source: [],
  technology: [],
  sprint: [],
  period: [],
};

const ROW: PublishedRow = {
  id: "p1",
  slug: "urun-1",
  name: "Ürün",
  summary: "Özet",
  category: "web",
  platform: "ios",
  platforms: ["ios"],
  maturity: "beta",
  published_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => {
  vi.resetAllMocks();
  rows.mockResolvedValue(ok([ROW]));
  covers.mockResolvedValue(ok(new Map([["p1", "https://imzali/kapak"]])));
  periods.mockResolvedValue(ok(new Map([["p1", PERIOD]])));
  options.mockResolvedValue(ok(OPTIONS));
});

describe("load_showcase_grid · hız (AC-3.4.2-02, TS-F3.4-012)", () => {
  it("liste ve kapak sorguları sözlükleri beklemeden başlar", async () => {
    const pending = deferred<Result<FilterOptions>>();
    options.mockReturnValue(pending.promise);

    const result = load_showcase_grid("q=QA&category=web");
    await vi.waitFor(() => expect(covers).toHaveBeenCalledWith(["p1"]));
    expect(rows).toHaveBeenCalledWith(expect.objectContaining({ q: "QA", category: ["web"] }));

    pending.resolve(ok(OPTIONS));
    const loaded = await result;
    expect(rows).toHaveBeenCalledTimes(1);
    expect(loaded).toEqual(
      ok({
        options: OPTIONS,
        query: expect.objectContaining({ q: "QA", category: ["web"] }),
        result: ok({
          products: [
            {
              id: "p1",
              slug: "urun-1",
              name: "Ürün",
              summary: "Özet",
              category: "web",
              maturity: "beta",
              platforms: [{ code: "ios", label: "iOS" }],
            },
          ],
          hasNextPage: false,
        }),
        covers: new Map([["p1", "https://imzali/kapak"]]),
        periods: new Map([["p1", PERIOD]]),
      }),
    );
  });

  it("bilinmeyen değer atılınca liste doğrulanmış seçimle yeniden sorgulanır", async () => {
    const loaded = await load_showcase_grid("category=web&category=yok");

    expect(rows).toHaveBeenCalledTimes(2);
    expect(rows).toHaveBeenLastCalledWith(expect.objectContaining({ category: ["web"] }));
    expect(loaded.ok && loaded.data.query.category).toEqual(["web"]);
  });

  it("çok sayıda değer içeren adreste sözlük beklenir, liste bir kez sorgulanır", async () => {
    const many = Array.from({ length: 51 }, (_, i) => `category=c${i}`).join("&");
    const loaded = await load_showcase_grid(`${many}&category=web`);

    expect(rows).toHaveBeenCalledTimes(1);
    expect(rows).toHaveBeenCalledWith(expect.objectContaining({ category: ["web"] }));
    expect(loaded.ok).toBe(true);
  });

  it("sözlük okunamazsa hata döner", async () => {
    options.mockResolvedValue(fail("Filtreler şu an yüklenemiyor."));

    await expect(load_showcase_grid("")).resolves.toEqual(fail("Filtreler şu an yüklenemiyor."));
  });

  it("liste okunamazsa hata sonucu döner, kapak istenmez", async () => {
    rows.mockResolvedValue(fail("Ürünler şu an yüklenemiyor."));

    const loaded = await load_showcase_grid("");
    expect(loaded.ok && loaded.data.result).toEqual(fail("Ürünler şu an yüklenemiyor."));
    expect(loaded.ok && loaded.data.covers).toEqual(new Map());
    expect(covers).not.toHaveBeenCalled();
    expect(loaded.ok && loaded.data.periods).toEqual(new Map());
    expect(periods).not.toHaveBeenCalled();
  });

  it("kapaklar okunamazsa liste yine döner, kapaklar boş", async () => {
    covers.mockResolvedValue(fail("Kapak görselleri şu an yüklenemiyor."));

    const loaded = await load_showcase_grid("");
    expect(loaded.ok && loaded.data.result.ok).toBe(true);
    expect(loaded.ok && loaded.data.covers).toEqual(new Map());
  });

  it("dönemler sayfadaki ürünler için okunur (AC-6.3.3-01)", async () => {
    await load_showcase_grid("");
    expect(periods).toHaveBeenCalledWith(["p1"]);
  });

  it("dönemler okunamazsa liste yine döner, kartlar dönemsiz çizilir", async () => {
    periods.mockResolvedValue(fail("Dönem bilgisi şu an okunamıyor."));

    const loaded = await load_showcase_grid("");
    expect(loaded.ok && loaded.data.result.ok).toBe(true);
    expect(loaded.ok && loaded.data.periods).toEqual(new Map());
  });
});
