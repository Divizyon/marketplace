import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveDraftState } from "./types";

// Sunucu modülleri ve bağımlılıklar taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));

const requireProductCreator = vi.fn();
const requireProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProductCreator: () => requireProductCreator(),
  requireProductMember: (id: string) => requireProductMember(id),
}));

const listProductFormOptions = vi.fn();
vi.mock("./queries", () => ({ listProductFormOptions: () => listProductFormOptions() }));

/** Zincirlenebilir sorgu taklidi: her çağrıyı kaydeder, await edilince `result` döner. */
type Call = [method: string, args: unknown[]];
function query(result: { data?: unknown; error?: unknown }) {
  const calls: Call[] = [];
  const builder: object = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          return (resolve: (v: unknown) => void) =>
            resolve({ data: result.data ?? null, error: result.error ?? null });
        }
        return (...args: unknown[]) => {
          calls.push([String(prop), args]);
          return builder;
        };
      },
    },
  );
  return { builder, calls };
}

let rpcResult: { data?: unknown; error?: unknown };
const rpc = vi.fn();
/** Tablo başına sırayla dönecek sorgu sonuçları. */
let tableResults: Record<string, ReturnType<typeof query>[]>;
const from = vi.fn((table: string) => {
  const next = tableResults[table]?.shift();
  if (!next) throw new Error(`beklenmeyen sorgu: ${table}`);
  return next.builder;
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      from,
      rpc: (...args: unknown[]) => {
        rpc(...args);
        return Promise.resolve({ data: rpcResult.data ?? null, error: rpcResult.error ?? null });
      },
    }),
  }),
}));

const { saveDraft } = await import("./actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const V1 = "2026-12-05T10:00:00.000000+00:00";
const V2 = "2026-12-05T10:05:00.000000+00:00";

const OPTIONS = {
  categories: [{ value: "cat_a", label: "Kategori A" }],
  platforms: [{ value: "plat_a", label: "Platform A" }],
  sources: [{ value: "src_a", label: "Kaynak A" }],
  partners: [],
  technologies: [
    { value: "t1", label: "T1" },
    { value: "t2", label: "T2" },
  ],
};

function form(values: Record<string, string | string[]>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) =>
    Array.isArray(v) ? v.forEach((item) => fd.append(k, item)) : fd.set(k, v),
  );
  return fd;
}

const existing = (values: Record<string, string | string[]> = {}) =>
  form({ product_id: PRODUCT_ID, updated_at: V1, ...values });

const save = (fd: FormData) => saveDraft({} as SaveDraftState, fd);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "user-session" });
  requireProductCreator.mockResolvedValue(undefined);
  requireProductMember.mockResolvedValue(undefined);
  listProductFormOptions.mockResolvedValue({ ok: true, data: OPTIONS });
  rpcResult = { data: PRODUCT_ID };
  tableResults = {};
});

describe("saveDraft · yeni taslak (AC-1.1.1-08)", () => {
  it("create_draft_product ile oluşturur, id ve sürümü döndürür", async () => {
    const version = query({ data: { updated_at: V1 } });
    tableResults.products = [version];

    const state = await save(form({ name: "  Ürün  ", slug: "urun", technologies: ["t1"] }));

    expect(state).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V1 } });
    expect(requireProductCreator).toHaveBeenCalledOnce();
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("create_draft_product", {
      p_name: "Ürün",
      p_summary: null,
      p_description: null,
      p_category: null,
      p_platform: null,
      p_source: null,
      p_slug: "urun",
      p_partner_id: null,
      p_technologies: ["t1"],
    });
    // Yedek yol: fonksiyon yalnızca id döndürdüğünde sürüm ayrıca okunur.
    expect(version.calls).toContainEqual(["eq", ["id", PRODUCT_ID]]);
  });

  it("fonksiyon updated_at döndürürse ek okuma yapmaz", async () => {
    rpcResult = { data: [{ id: PRODUCT_ID, updated_at: V1 }] };
    const state = await save(form({}));
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
    expect(from).not.toHaveBeenCalled();
  });

  it("kullanıcı kimliğini formdan almaz; fonksiyona kullanıcı parametresi gitmez", async () => {
    tableResults.products = [query({ data: { updated_at: V1 } })];
    await save(form({ user_id: "baska-kullanici", is_owner: "true" }));
    const args = rpc.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(args).some((k) => /user|owner|actor/.test(k))).toBe(false);
  });

  it("sürüm okunamazsa id'yi boş sürümle döndürür; sonraki kayıt yeni ürün açmaz", async () => {
    tableResults.products = [query({ error: { message: "okunamadı" } })];
    const state = await save(form({}));
    expect(state.error).toMatch(/oluşturuldu/);
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: "" });

    const again = await save(form({ product_id: PRODUCT_ID, updated_at: "" }));
    expect(again.error).toMatch(/Sayfayı yenileyip/);
    expect(rpc).toHaveBeenCalledOnce();
  });
});

describe("saveDraft · mevcut taslak", () => {
  it("üye kontrolünden sonra id, durum, silinmemişlik ve sürüm koşuluyla günceller", async () => {
    const update = query({ data: [{ id: PRODUCT_ID, updated_at: V2 }] });
    const del = query({});
    const insert = query({});
    tableResults.products = [update];
    tableResults.product_technologies = [del, insert];

    const state = await save(existing({ name: "Yeni ad", technologies: ["t1", "t2"] }));

    expect(state).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V2 } });
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(requireProductCreator).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(update.calls).toEqual(
      expect.arrayContaining([
        ["eq", ["id", PRODUCT_ID]],
        ["eq", ["status", "draft"]],
        ["eq", ["is_deleted", false]],
        ["eq", ["updated_at", V1]],
      ]),
    );
    const values = update.calls.find(([m]) => m === "update")?.[1][0] as Record<string, unknown>;
    expect(values).toMatchObject({ name: "Yeni ad", slug: null });
    expect(values).not.toHaveProperty("technologies");
    expect(values).not.toHaveProperty("status");
    expect(insert.calls).toContainEqual([
      "insert",
      [
        [
          { product_id: PRODUCT_ID, technology_code: "t1" },
          { product_id: PRODUCT_ID, technology_code: "t2" },
        ],
      ],
    ]);
  });

  it("sürüm tutmazsa (0 satır) üzerine yazmaz, kullanıcıyı bilgilendirir", async () => {
    tableResults.products = [query({ data: [] })];
    const state = await save(existing({ name: "Eski sekmeden" }));
    expect(state.error).toMatch(/daha yeni kaydedilmiş/);
    expect(state.success).toBeUndefined();
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
    expect(from).not.toHaveBeenCalledWith("product_technologies");
  });

  it("etiketler kaydedilemezse yeni sürümle hata döndürür", async () => {
    tableResults.products = [query({ data: [{ id: PRODUCT_ID, updated_at: V2 }] })];
    tableResults.product_technologies = [query({ error: { message: "hata" } })];
    const state = await save(existing({ technologies: ["t1"] }));
    expect(state.error).toMatch(/teknoloji etiketleri kaydedilemedi/);
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V2 });
  });

  it("doğrulama hatasında taslak bilgisini korur ve yazmaz", async () => {
    const state = await save(existing({ category: "yok" }));
    expect(state.fieldErrors?.category).toBeDefined();
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
    expect(from).not.toHaveBeenCalled();
  });

  it("geçersiz gizli alanları reddeder", async () => {
    const state = await save(form({ product_id: "1; drop", updated_at: V1 }));
    expect(state.error).toMatch(/Sayfayı yenileyip/);
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });
});

describe("saveDraft · slug çakışması (AC-1.1.1-06)", () => {
  it("oluşturmada unique ihlalini slug alanına döndürür (ayrıntıda slug)", async () => {
    rpcResult = {
      error: {
        code: "23505",
        message: "duplicate key",
        details: "Key (slug)=(urun) already exists.",
      },
    };
    const state = await save(form({ slug: "urun" }));
    expect(state).toEqual({ fieldErrors: { slug: expect.stringMatching(/kullanılıyor/) } });
  });

  it("güncellemede unique ihlalini slug alanına döndürür (kısıt adında slug)", async () => {
    tableResults.products = [
      query({
        error: {
          code: "23505",
          message: 'duplicate key value violates unique constraint "products_slug_key"',
          details: null,
        },
      }),
    ];
    const state = await save(existing({ slug: "urun" }));
    expect(state.fieldErrors?.slug).toMatch(/kullanılıyor/);
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
  });

  it("slug dışındaki unique ihlalini genel hata olarak döndürür", async () => {
    rpcResult = { error: { code: "23505", message: "duplicate key", details: "Key (id)=(x)" } };
    const state = await save(form({}));
    expect(state.fieldErrors).toBeUndefined();
    expect(state.error).toMatch(/kaydedilemedi/);
  });
});

describe("saveDraft · yetki (AC-1.1.1-09)", () => {
  it("oluşturma yetkisi yoksa yazmaz", async () => {
    requireProductCreator.mockRejectedValue(new Error("yetkisiz"));
    await expect(save(form({ name: "Ürün" }))).rejects.toThrow("yetkisiz");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ürün ekibinde değilse güncellemez", async () => {
    requireProductMember.mockRejectedValue(new Error("üye değil"));
    await expect(save(existing())).rejects.toThrow("üye değil");
    expect(from).not.toHaveBeenCalled();
  });

  it("önce oturumu doğrular", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(save(form({}))).rejects.toThrow("NEXT_REDIRECT");
    expect(requireProductCreator).not.toHaveBeenCalled();
  });
});
