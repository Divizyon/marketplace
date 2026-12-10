import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const requireProgramTeam = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: () => requireProgramTeam() }));

// Tablo adına göre sırayla verilen yanıtlar; zincir metotları kaydedilir. `gt("created_at", t)`
// DB gibi davranır: dizi yanıtında `created_at > t` olmayan satırları eler.
type Row = { created_at?: string };
type Response = { data: unknown; error: unknown };
const responses: Record<string, Response[]> = {};
const calls: [string, string, unknown[]][] = [];
function table(name: string) {
  const chain: Record<string, unknown> = {};
  let after: string | null = null;
  for (const method of ["select", "eq", "in", "order", "limit", "gt", "or"]) {
    chain[method] = (...args: unknown[]) => {
      calls.push([name, method, args]);
      if (method === "gt" && args[0] === "created_at") after = args[1] as string;
      return chain;
    };
  }
  const apply = (response: Response | undefined) => {
    if (!response || after === null || !Array.isArray(response.data)) return response;
    const bound = Date.parse(after);
    const data = (response.data as Row[]).filter((row) => Date.parse(row.created_at!) > bound);
    return { ...response, data };
  };
  const next = () => Promise.resolve(apply(responses[name].shift()));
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
// Kaldırmadan sonraki ret (yeniden gönderimin geri çevrilmesi) ve ilk yayın öncesi ret.
const REJECTED_AT = "2026-12-06T14:00:00+00:00";
const OLD_REJECTED_AT = "2026-11-20T14:00:00+00:00";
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
    expect(calls).toContainEqual(["activity_log", "gt", ["created_at", UNPUBLISHED_AT]]);
    expect(calls).toContainEqual(["activity_log", "order", ["id", { ascending: false }]]);
    expect(calls).toContainEqual(["activity_log", "limit", [5]]);
  });

  it("kaldırmadan önceki retleri listelemez, sonrakileri listeler", async () => {
    responses.products = [pending];
    responses.activity_log = [
      submitted({ previous_status: "unpublished" }),
      { data: { details: { reason: UNPUBLISH_REASON }, created_at: UNPUBLISHED_AT }, error: null },
      {
        data: [
          { details: { reason: REJECTION_REASON }, created_at: REJECTED_AT },
          {
            details: { reason: "İlk yayın öncesi ret gerekçesi, listede olmamalı." },
            created_at: OLD_REJECTED_AT,
          },
          { details: { reason: "Kaldırmayla aynı anda, sınır dışı." }, created_at: UNPUBLISHED_AT },
        ],
        error: null,
      },
    ];

    const result = await get_resubmission_info(PRODUCT_ID);
    expect(result).toEqual({
      ok: true,
      data: {
        is_resubmission: true,
        unpublish: { reason: UNPUBLISH_REASON, unpublished_at: UNPUBLISHED_AT },
        rejections: [{ reason: REJECTION_REASON, rejected_at: REJECTED_AT }],
      },
    });
  });

  it("kaldırmadan sonra ret yoksa liste boştur", async () => {
    responses.products = [pending];
    responses.activity_log = [
      submitted({ previous_status: "unpublished" }),
      { data: { details: { reason: UNPUBLISH_REASON }, created_at: UNPUBLISHED_AT }, error: null },
      {
        data: [{ details: { reason: REJECTION_REASON }, created_at: OLD_REJECTED_AT }],
        error: null,
      },
    ];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toMatchObject({
      ok: true,
      data: { is_resubmission: true, rejections: [] },
    });
  });

  it("kaldırma kaydı yoksa ret listesi boştur ve retler okunmaz", async () => {
    responses.products = [pending];
    responses.activity_log = [
      submitted({ previous_status: "unpublished" }),
      { data: null, error: null },
    ];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: { is_resubmission: true, unpublish: null, rejections: [] },
    });
    expect(calls).not.toContainEqual(["activity_log", "eq", ["action", "rejected"]]);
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

  it("gerekçeler okunamıyorsa null döner, çökmez", async () => {
    responses.products = [pending];
    responses.activity_log = [
      submitted({ previous_status: "unpublished" }),
      { data: { details: null, created_at: UNPUBLISHED_AT }, error: null },
      { data: [{ details: { reason: 42 }, created_at: REJECTED_AT }], error: null },
    ];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: {
        is_resubmission: true,
        unpublish: { reason: null, unpublished_at: UNPUBLISHED_AT },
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
      { data: null, error: { message: "unpublished down" } },
    ];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual(failed);

    responses.products = [pending];
    responses.activity_log = [
      submitted({ previous_status: "unpublished" }),
      { data: { details: { reason: UNPUBLISH_REASON }, created_at: UNPUBLISHED_AT }, error: null },
      { data: null, error: { message: "rejected down" } },
    ];
    await expect(get_resubmission_info(PRODUCT_ID)).resolves.toEqual(failed);
  });
});

describe("get_last_published_at", () => {
  it("ürün başına en yeni yayın kaydının zamanını seçer", async () => {
    responses.activity_log = [
      {
        data: [
          { product_id: PRODUCT_ID, created_at: "2026-12-08T12:30:00+00:00" },
          { product_id: OTHER_ID, created_at: "2026-12-07T08:00:00+00:00" },
          { product_id: PRODUCT_ID, created_at: "2026-12-01T08:00:00+00:00" },
        ],
        error: null,
      },
      { data: [], error: null },
    ];
    await expect(get_last_published_at([PRODUCT_ID, OTHER_ID, "kayitsiz"])).resolves.toEqual({
      ok: true,
      data: {
        [PRODUCT_ID]: "2026-12-08T12:30:00+00:00",
        [OTHER_ID]: "2026-12-07T08:00:00+00:00",
      },
    });
    expect(calls).toContainEqual([
      "activity_log",
      "in",
      ["action", ["published", "revision_approved", "unarchived"]],
    ]);
    expect(calls).toContainEqual([
      "activity_log",
      "in",
      ["product_id", [PRODUCT_ID, OTHER_ID, "kayitsiz"]],
    ]);
    expect(calls).toContainEqual(["activity_log", "order", ["created_at", { ascending: false }]]);
  });

  it("API ilk sayfayı kesse bile eşit zamanlı sonraki yayın kaydını bulur", async () => {
    const created_at = "2026-12-08T12:30:00+00:00";
    responses.activity_log = [
      { data: [{ id: 2, product_id: PRODUCT_ID, created_at }], error: null },
      { data: [{ id: 1, product_id: OTHER_ID, created_at }], error: null },
    ];

    await expect(get_last_published_at([PRODUCT_ID, OTHER_ID])).resolves.toEqual({
      ok: true,
      data: { [PRODUCT_ID]: created_at, [OTHER_ID]: created_at },
    });
    expect(calls).toContainEqual(["activity_log", "order", ["id", { ascending: false }]]);
    expect(calls).toContainEqual(["activity_log", "limit", [100]]);
    expect(calls).toContainEqual(["activity_log", "in", ["product_id", [OTHER_ID]]]);
    expect(calls).toContainEqual([
      "activity_log",
      "or",
      [`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.2)`],
    ]);
    expect(responses.activity_log).toHaveLength(0);
  });
  it("revizyon onayı ve arşivden yayına alma da son yayın sayılır (TS-F2.3-008)", async () => {
    // DB created_at'e göre azalan sırada döner; ürün başına ilk satır seçilir.
    responses.activity_log = [
      {
        data: [
          { product_id: OTHER_ID, action: "unarchived", created_at: "2026-12-09T10:00:00+00:00" },
          {
            product_id: PRODUCT_ID,
            action: "revision_approved",
            created_at: "2026-12-08T16:45:00+00:00",
          },
          { product_id: PRODUCT_ID, action: "published", created_at: "2026-12-02T09:00:00+00:00" },
          { product_id: OTHER_ID, action: "published", created_at: "2026-11-28T09:00:00+00:00" },
        ],
        error: null,
      },
    ];
    await expect(get_last_published_at([PRODUCT_ID, OTHER_ID])).resolves.toEqual({
      ok: true,
      data: {
        [PRODUCT_ID]: "2026-12-08T16:45:00+00:00",
        [OTHER_ID]: "2026-12-09T10:00:00+00:00",
      },
    });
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
