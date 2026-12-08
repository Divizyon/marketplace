import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const requireProgramTeam = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: () => requireProgramTeam() }));

// Tablo adına göre sırayla verilen yanıtlar; zincir metotları kaydedilir.
const responses: Record<string, unknown[]> = {};
const calls: [string, string, unknown[]][] = [];
function table(name: string) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order", "limit"]) {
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

const { get_last_published_at, get_resubmission_info } = await import("./queries");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000026";
const OTHER_ID = "00000000-0000-4000-8000-000000000027";
const UNPUBLISHED_AT = "2026-12-05T09:15:00+00:00";
const REJECTED_AT = "2026-11-20T14:00:00+00:00";
const UNPUBLISH_REASON = "Canlı demo bağlantısı bir haftadır erişilemiyor.";
const REJECTION_REASON = "Açıklama ürünün ne yaptığını anlatmıyor, lütfen genişletin.";

const pending = { data: { status: "pending_review" }, error: null };
const submitted = (details: unknown) => ({ data: { details }, error: null });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireProgramTeam.mockResolvedValue(undefined);
  calls.length = 0;
  for (const key of Object.keys(responses)) delete responses[key];
});

describe("get_resubmission_info", () => {
  it("son gönderim kaldırılmış üründen geldiyse kaldırma ve geri çevirme kayıtlarını döndürür", async () => {
    responses.products = [pending];
    responses.activity_log = [
      submitted({ previous_status: "unpublished", submitted_at_utc: "2026-12-08T10:00:00" }),
      { data: { details: { reason: UNPUBLISH_REASON }, created_at: UNPUBLISHED_AT }, error: null },
      {
        data: [
          {
            details: { reason: REJECTION_REASON, rejected_fields: ["description"] },
            created_at: REJECTED_AT,
          },
        ],
        error: null,
      },
    ];

    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: {
        is_resubmission: true,
        unpublish: { reason: UNPUBLISH_REASON, unpublished_at: UNPUBLISHED_AT },
        rejections: [{ reason: REJECTION_REASON, rejected_at: REJECTED_AT }],
      },
    });
    expect(calls).toContainEqual(["products", "eq", ["is_deleted", false]]);
    expect(calls).toContainEqual(["activity_log", "eq", ["action", "submitted"]]);
    expect(calls).toContainEqual(["activity_log", "eq", ["action", "unpublished"]]);
    expect(calls).toContainEqual(["activity_log", "eq", ["action", "rejected"]]);
    expect(calls).toContainEqual(["activity_log", "order", ["id", { ascending: false }]]);
    expect(calls).toContainEqual(["activity_log", "limit", [5]]);
  });

  it("Program Ekibi yetkisini DB'den önce kontrol eder", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Program Ekibi yetkisi gerekiyor."));
    await expect(get_resubmission_info(PRODUCT_ID)).rejects.toThrow();
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each([
    ["taslaktan gönderim", { previous_status: "draft" }],
    ["giriş durumu olmayan eski kayıt", {}],
    ["details null", null],
    ["details dizi", ["unpublished"]],
    ["previous_status metin değil", { previous_status: 1 }],
  ])("%s yeniden gönderim sayılmaz", async (_name, details) => {
    responses.products = [pending];
    responses.activity_log = [submitted(details)];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: { is_resubmission: false },
    });
  });

  it("son gönderim kaydı yoksa yeniden gönderim sayılmaz", async () => {
    responses.products = [pending];
    responses.activity_log = [{ data: null, error: null }];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: { is_resubmission: false },
    });
  });

  it.each([
    ["incelemede olmayan ürün", { data: { status: "unpublished" }, error: null }],
    ["silinmiş ya da görünmeyen ürün", { data: null, error: null }],
  ])("%s için işlem kaydı okunmaz", async (_name, product) => {
    responses.products = [product];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: { is_resubmission: false },
    });
    expect(calls.some(([name]) => name === "activity_log")).toBe(false);
  });

  it("kaldırma kaydı yoksa ve gerekçeler okunamıyorsa null döner, çökmez", async () => {
    responses.products = [pending];
    responses.activity_log = [
      submitted({ previous_status: "unpublished" }),
      { data: null, error: null },
      { data: [{ details: { reason: 42 }, created_at: REJECTED_AT }], error: null },
    ];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: {
        is_resubmission: true,
        unpublish: null,
        rejections: [{ reason: null, rejected_at: REJECTED_AT }],
      },
    });
  });

  it("okuma hatasında ham mesajı göstermeden fail döner", async () => {
    const failed = {
      ok: false,
      error: "Yeniden gönderim bilgisi şu an okunamadı.",
    };

    responses.products = [{ data: null, error: { message: "products down" } }];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual(failed);

    responses.products = [pending];
    responses.activity_log = [{ data: null, error: { message: "log down" } }];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual(failed);

    responses.products = [pending];
    responses.activity_log = [
      submitted({ previous_status: "unpublished" }),
      { data: null, error: null },
      { data: null, error: { message: "rejected down" } },
    ];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual(failed);
  });
});

describe("get_last_published_at", () => {
  it("ürün başına en yeni published kaydının zamanını seçer", async () => {
    responses.activity_log = [
      {
        data: [
          { product_id: PRODUCT_ID, created_at: "2026-12-08T12:30:00+00:00" },
          { product_id: OTHER_ID, created_at: "2026-12-07T08:00:00+00:00" },
          { product_id: PRODUCT_ID, created_at: "2026-12-01T08:00:00+00:00" },
        ],
        error: null,
      },
    ];
    await expect(get_last_published_at([PRODUCT_ID, OTHER_ID, "kayitsiz"])).resolves.toEqual({
      ok: true,
      data: {
        [PRODUCT_ID]: "2026-12-08T12:30:00+00:00",
        [OTHER_ID]: "2026-12-07T08:00:00+00:00",
      },
    });
    expect(calls).toContainEqual(["activity_log", "eq", ["action", "published"]]);
    expect(calls).toContainEqual([
      "activity_log",
      "in",
      ["product_id", [PRODUCT_ID, OTHER_ID, "kayitsiz"]],
    ]);
    expect(calls).toContainEqual(["activity_log", "order", ["created_at", { ascending: false }]]);
  });

  it("boş listede DB'ye gitmez", async () => {
    await expect(get_last_published_at([])).resolves.toEqual({ ok: true, data: {} });
    expect(createClient).not.toHaveBeenCalled();
    expect(requireProgramTeam).toHaveBeenCalled();
  });

  it("okuma hatasında fail döner", async () => {
    responses.activity_log = [{ data: null, error: { message: "x" } }];
    await expect(get_last_published_at([PRODUCT_ID])).resolves.toEqual({
      ok: false,
      error: "Yayın tarihleri şu an okunamadı.",
    });
  });
});
