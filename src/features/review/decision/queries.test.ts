import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const requireProgramTeam = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: () => requireProgramTeam() }));

// Tablo adına göre sırayla verilen yanıtlar; zincir metotları kaydedilir.
const responses: Record<string, unknown[]> = {};
const calls: [string, string, unknown[]][] = [];
function table(name: string) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order", "limit"]) {
    chain[method] = (...args: unknown[]) => {
      calls.push([name, method, args]);
      return chain;
    };
  }
  const next = () => Promise.resolve(responses[name].shift());
  chain.maybeSingle = next;
  chain.then = (resolve: (v: unknown) => unknown) => next().then(resolve);
  return chain;
}
const createClient = vi.fn(async () => ({ schema: () => ({ from: table }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));
const listUnitCategories = vi.fn();
vi.mock("@/shared/units/server", () => ({ listUnitCategories: () => listUnitCategories() }));

const { get_last_rejection, get_publish_candidate, get_revision_candidate } =
  await import("./queries");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000021";
const V1 = "2026-12-08T10:00:00.123456+00:00";
const LINKS = [{ link_type: "live_demo", url: "https://demo.example.test" }];

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  calls.length = 0;
  for (const key of Object.keys(responses)) delete responses[key];
  listUnitCategories.mockResolvedValue({
    ok: true,
    data: [
      { code: "web", label: "Web", unit: "yazilim", isActive: true },
      { code: "film", label: "Film", unit: "animasyon", isActive: true },
    ],
  });
});

describe("get_publish_candidate", () => {
  it("silinmemiş ürünün durumunu, sürüm metnini ve bağlantılarını döndürür", async () => {
    responses.products = [
      {
        data: { status: "pending_review", updated_at: V1, name: "Ürün", slug: "urun" },
        error: null,
      },
    ];
    responses.product_links = [{ data: LINKS, error: null }];
    await expect(get_publish_candidate(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: {
        kind: "found",
        status: "pending_review",
        updated_at: V1,
        name: "Ürün",
        slug: "urun",
        links: LINKS,
        video: { unit: null },
      },
    });
    expect(calls).toContainEqual(["products", "eq", ["is_deleted", false]]);
  });

  it("video kanıtı için kategorinin birimini ve ürünün video adresini döndürür (T-157)", async () => {
    responses.products = [
      {
        data: {
          status: "pending_review",
          updated_at: V1,
          name: "Ürün",
          slug: "urun",
          category: "film",
          video_url: "https://vimeo.com/123456",
        },
        error: null,
      },
    ];
    responses.product_links = [{ data: [], error: null }];
    await expect(get_publish_candidate(PRODUCT_ID)).resolves.toMatchObject({
      ok: true,
      data: { video: { unit: "animasyon", video_url: "https://vimeo.com/123456" } },
    });
  });

  it("kategori sözlüğü okunamazsa aday okunamaz (T-157)", async () => {
    listUnitCategories.mockResolvedValue({ ok: false, error: "x" });
    responses.products = [
      { data: { status: "pending_review", updated_at: V1, category: "film" }, error: null },
    ];
    responses.product_links = [{ data: [], error: null }];
    await expect(get_publish_candidate(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });

  it("ürün yoksa not_found; okuma hatasında fail", async () => {
    responses.products = [
      { data: null, error: null },
      { data: null, error: { message: "x" } },
    ];
    await expect(get_publish_candidate(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: { kind: "not_found" },
    });
    await expect(get_publish_candidate(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });
});

describe("get_revision_candidate", () => {
  it("revizyonu, ürünün sürümünü ve ürünün bağlantılarını birleştirir", async () => {
    responses.product_revisions = [
      { data: { product_id: PRODUCT_ID, status: "pending", updated_at: "R" }, error: null },
    ];
    responses.products = [
      { data: { status: "published", updated_at: V1, name: "Ürün", slug: "urun" }, error: null },
    ];
    responses.product_links = [{ data: LINKS, error: null }];
    await expect(get_revision_candidate(REVISION_ID)).resolves.toEqual({
      ok: true,
      data: {
        kind: "found",
        product_id: PRODUCT_ID,
        revision_status: "pending",
        revision_updated_at: "R",
        product_status: "published",
        product_updated_at: V1,
        product_name: "Ürün",
        product_slug: "urun",
        links: LINKS,
        video: { unit: null },
      },
    });
  });

  it("video kanıtı revizyon uygulandıktan sonraki kategori ve videoyla hesaplanır (T-157)", async () => {
    responses.product_revisions = [
      {
        data: {
          product_id: PRODUCT_ID,
          status: "pending",
          updated_at: "R",
          changes: { category: "film", video_url: "https://vimeo.com/999" },
        },
        error: null,
      },
      {
        data: { product_id: PRODUCT_ID, status: "pending", updated_at: "R", changes: {} },
        error: null,
      },
    ];
    const published = {
      status: "published",
      updated_at: V1,
      category: "web",
      video_url: "https://vimeo.com/123456",
    };
    responses.products = [
      { data: published, error: null },
      { data: published, error: null },
    ];
    responses.product_links = [
      { data: [], error: null },
      { data: [], error: null },
    ];
    await expect(get_revision_candidate(REVISION_ID)).resolves.toMatchObject({
      data: { video: { unit: "animasyon", video_url: "https://vimeo.com/999" } },
    });
    await expect(get_revision_candidate(REVISION_ID)).resolves.toMatchObject({
      data: { video: { unit: "yazilim", video_url: "https://vimeo.com/123456" } },
    });
  });

  it("revizyon bağlantı öneriyorsa kanıt adayı önerilen listedir (T-009)", async () => {
    const proposed = [
      { link_type: "app_store", title: "App Store", url: "https://apps.apple.com/app/id1" },
    ];
    responses.product_revisions = [
      {
        data: {
          product_id: PRODUCT_ID,
          status: "pending",
          updated_at: "R",
          changes: { links: proposed },
        },
        error: null,
      },
    ];
    responses.products = [{ data: { status: "published", updated_at: V1 }, error: null }];
    const result = await get_revision_candidate(REVISION_ID);
    expect(result).toMatchObject({
      ok: true,
      data: { links: [{ link_type: "app_store", url: "https://apps.apple.com/app/id1" }] },
    });
    expect(calls.some(([table]) => table === "product_links")).toBe(false);
  });

  it("önerilen liste geçersizse onay adayı okunamaz", async () => {
    responses.product_revisions = [
      {
        data: {
          product_id: PRODUCT_ID,
          status: "pending",
          updated_at: "R",
          changes: { links: [{ link_type: "live_demo", title: "x", url: "http://x" }] },
        },
        error: null,
      },
    ];
    responses.products = [{ data: { status: "published", updated_at: V1 }, error: null }];
    await expect(get_revision_candidate(REVISION_ID)).resolves.toMatchObject({ ok: false });
  });
});

describe("get_last_rejection · activity_log", () => {
  it("Program Ekibi yetkisiyle başvurunun son `rejected` kaydını okur", async () => {
    const row = { actor_id: "00000000-0000-4000-8000-0000000000aa", created_at: V1 };
    responses.activity_log = [{ data: row, error: null }];
    await expect(get_last_rejection(PRODUCT_ID)).resolves.toEqual({ ok: true, data: row });
    expect(requireProgramTeam).toHaveBeenCalled();
    expect(calls).toContainEqual(["activity_log", "select", ["actor_id, created_at"]]);
    expect(calls).toContainEqual(["activity_log", "eq", ["action", "rejected"]]);
    expect(calls).toContainEqual(["activity_log", "order", ["created_at", { ascending: false }]]);
  });

  it("revizyon verilirse o revizyonun `revision_rejected` kaydı", async () => {
    responses.activity_log = [{ data: null, error: null }];
    await expect(get_last_rejection(PRODUCT_ID, REVISION_ID)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(calls).toContainEqual(["activity_log", "eq", ["revision_id", REVISION_ID]]);
    expect(calls).toContainEqual(["activity_log", "eq", ["action", "revision_rejected"]]);
  });
});
