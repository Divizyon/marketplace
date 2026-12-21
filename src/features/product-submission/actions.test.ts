import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveDraftState } from "./types";

// Sunucu modülleri ve bağımlılıklar taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const get_session_user = vi.fn();
const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getSessionUser: () => get_session_user(),
  requireUser: (...a: unknown[]) => requireUser(...a),
}));

const requireProductCreator = vi.fn();
const requireProductMember = vi.fn();
const PRODUCT_CREATOR_REQUIRED = "Yeni ürün oluşturma yetkiniz yok (test).";
vi.mock("@/lib/auth/permissions", () => ({
  PRODUCT_CREATOR_REQUIRED,
  hasPermissionHint: (e: { code?: string; hint?: string } | null, hint: string) =>
    e?.code === "42501" && e.hint === hint,
  requireProductCreator: () => requireProductCreator(),
  requireProductMember: (id: string) => requireProductMember(id),
}));

const listProductFormOptions = vi.fn();
const hasLiveEligibleLink = vi.fn();
const getProductVideoUrl = vi.fn();
const get_product_for_edit = vi.fn();
const get_product_technologies = vi.fn();
const get_product_platforms = vi.fn();
vi.mock("./queries", () => ({
  listProductFormOptions: () => listProductFormOptions(),
  hasLiveEligibleLink: (id: string) => hasLiveEligibleLink(id),
  getProductVideoUrl: (id: string) => getProductVideoUrl(id),
  getProductForEdit: (id: string) => get_product_for_edit(id),
  getProductTechnologies: (id: string) => get_product_technologies(id),
  getProductPlatforms: (id: string, legacy?: string | null) => get_product_platforms(id, legacy),
}));

/** Fonksiyon adına göre RPC sonucu. Tablolara doğrudan yazım beklenmez: `from` çağrılırsa test düşer. */
let rpcResults: Record<string, { data?: unknown; error?: unknown }>;
const rpc = vi.fn();
const from = vi.fn((table: string) => {
  throw new Error(`beklenmeyen tablo erişimi: ${table}`);
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      from,
      rpc: (name: string, args: unknown) => {
        rpc(name, args);
        const result = rpcResults[name] ?? {};
        return Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
      },
    }),
  }),
}));

const { checkDraftTarget, saveDraft } = await import("./actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const V1 = "2026-12-05T10:00:00.000000+00:00";
const V2 = "2026-12-05T10:05:00.000000+00:00";

const OPTIONS = {
  categories: [
    { value: "cat_a", label: "Kategori A" },
    { value: "cat_anim", label: "Kısa Film", unit: "animasyon" },
  ],
  platforms: [
    { value: "plat_a", label: "Platform A" },
    { value: "plat_b", label: "Platform B" },
  ],
  sources: [
    { value: "src_a", label: "Kaynak A" },
    { value: "sprint_case", label: "Sprint case" },
  ],
  sprints: [
    {
      id: 4,
      name: "Sprint 4",
      iteration_name: "İterasyon 4",
      starts_on: "2026-12-07",
      ends_on: "2026-12-13",
      label: "Sprint 4",
    },
  ],
  partners: [],
  technologies: [
    { value: "t1", label: "T1" },
    { value: "t2", label: "T2" },
  ],
  maturity_levels: [
    { value: "beta", label: "Beta", description: null },
    { value: "live", label: "Yayında", description: null },
  ],
};

function form(values: Record<string, string | string[]>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) =>
    Array.isArray(v) ? v.forEach((item) => fd.append(k, item)) : fd.set(k, v),
  );
  return fd;
}

/** Henüz kaydedilmemiş form: id sayfada üretildi, sürüm boş. */
const fresh = (values: Record<string, string | string[]> = {}) =>
  form({ product_id: PRODUCT_ID, updated_at: "", ...values });

const existing = (values: Record<string, string | string[]> = {}) =>
  form({ product_id: PRODUCT_ID, updated_at: V1, ...values });

const save = (fd: FormData) => saveDraft({} as SaveDraftState, fd);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  get_session_user.mockResolvedValue({ id: "user-session" });
  requireProductCreator.mockResolvedValue(undefined);
  requireProductMember.mockResolvedValue(undefined);
  listProductFormOptions.mockResolvedValue({ ok: true, data: OPTIONS });
  hasLiveEligibleLink.mockResolvedValue({ ok: true, data: false });
  getProductVideoUrl.mockResolvedValue({ ok: true, data: null });
  get_product_for_edit.mockImplementation(() => {
    const [operation, args] = rpc.mock.lastCall ?? [];
    if (operation !== "create_draft_product") return { ok: true, data: { kind: "not_found" } };
    const values = Object.fromEntries(
      Object.keys(FIELD_ARGS).map((key) => [key.slice(2), args[key]]),
    );
    return {
      ok: true,
      data: {
        kind: "found",
        product: {
          ...values,
          id: PRODUCT_ID,
          updated_at: V1,
          status: "draft",
        },
      },
    };
  });
  get_product_technologies.mockImplementation(() => ({
    ok: true,
    data: rpc.mock.lastCall?.[1]?.p_technologies ?? [],
  }));
  get_product_platforms.mockImplementation(() => ({
    ok: true,
    data: [...(rpc.mock.lastCall?.[1]?.p_platforms ?? [])],
  }));
  rpcResults = {
    create_draft_product: { data: [{ id: PRODUCT_ID, updated_at: V1 }] },
    update_draft_product: { data: V2 },
  };
});

const FIELD_ARGS = {
  p_name: null,
  p_summary: null,
  p_description: null,
  p_category: null,
  p_platform: null,
  p_platforms: [],
  p_source: null,
  p_slug: null,
  p_partner_id: null,
  p_technologies: [],
  p_maturity: null,
  p_support_email: null,
  p_sprint_id: null,
};

it("önceden oluşturulan ürünün farklı değerleri varsa ilk kayıt tekrarı başarı dönmez", async () => {
  get_product_for_edit.mockResolvedValue({
    ok: true,
    data: {
      kind: "found",
      product: {
        id: PRODUCT_ID,
        updated_at: V1,
        status: "draft",
        name: "Önceden kaydedilen ad",
      },
    },
  });
  const result = await save(fresh({ name: "Cihazdaki yeni ad" }));

  expect(result.success).toBeUndefined();
  expect(result.server_draft?.values.name).toBe("Önceden kaydedilen ad");
  expect(result.server_draft?.version.updated_at).toBe(V1);
  expect(rpc).toHaveBeenCalledOnce();
});

it("koşullu güncelleme reddedilince yetkili güncel sürümü yazmadan döndürür", async () => {
  rpcResults.update_draft_product = { data: null };
  get_product_for_edit.mockResolvedValue({
    ok: true,
    data: {
      kind: "found",
      product: {
        id: PRODUCT_ID,
        updated_at: V2,
        status: "unpublished",
        name: "Diğer sekmenin kaydı",
      },
    },
  });

  const result = await save(existing({ name: "Eski sekmenin değeri" }));
  expect(result.success).toBeUndefined();
  expect(result.product?.updated_at).toBe(V1);
  expect(result.server_draft?.version.updated_at).toBe(V2);
  expect(result.server_draft?.values.name).toBe("Diğer sekmenin kaydı");
  expect(rpc).toHaveBeenCalledOnce();
});

describe("saveDraft · yeni taslak (AC-1.1.1-08)", () => {
  it("create_draft_product'a formdaki id'yi p_id olarak gönderir, dönen sürümü kullanır", async () => {
    const state = await save(fresh({ name: "  Ürün  ", slug: "urun", technologies: ["t1"] }));

    expect(state).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V1 } });
    expect(requireProductCreator).toHaveBeenCalledOnce();
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("create_draft_product", {
      ...FIELD_ARGS,
      p_name: "Ürün",
      p_slug: "urun",
      p_technologies: ["t1"],
      p_id: PRODUCT_ID,
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("platformların okuma sırası değişirse ilk kaydı başarılı sayar", async () => {
    get_product_platforms.mockResolvedValueOnce({ ok: true, data: ["plat_b", "plat_a"] });

    const result = await save(fresh({ platforms: ["plat_a", "plat_b"] }));

    expect(result).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V1 } });
  });

  it("aynı kimlikle tekrar oluşturmada kayıtlı platform farklıysa çakışmayı korur", async () => {
    get_product_platforms.mockResolvedValueOnce({ ok: true, data: ["plat_b"] });

    const result = await save(fresh({ platforms: ["plat_a"] }));

    expect(result.success).toBeUndefined();
    expect(result.server_draft?.values.platforms).toEqual(["plat_b"]);
    expect(rpc).toHaveBeenCalledOnce();
  });

  it("yalnız kategorisi olan ilk taslağın sürümüyle sonraki alanları aynı ürüne yazar", async () => {
    const first = await save(fresh({ category: "cat_a" }));
    expect(first.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });

    const edits = {
      name: "Yerel ürün",
      summary: "Yerel özet",
      description: "Yerel açıklama",
      category: "cat_a",
      source: "src_a",
    };
    const result = await save(
      form({
        product_id: first.product!.id,
        updated_at: first.product!.updated_at,
        ...edits,
      }),
    );

    expect(rpc.mock.calls.map(([operation]) => operation)).toEqual([
      "create_draft_product",
      "update_draft_product",
    ]);
    expect(rpc.mock.lastCall?.[1]).toMatchObject({
      p_id: PRODUCT_ID,
      p_updated_at: V1,
      p_name: edits.name,
      p_summary: edits.summary,
      p_description: edits.description,
      p_category: edits.category,
      p_source: edits.source,
    });
    expect(result).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V2 } });
  });

  it("olgunluk ve destek e-postasını p_maturity ve p_support_email olarak gönderir", async () => {
    await save(fresh({ name: "Ürün", maturity: "beta", support_email: "destek@ornek.test" }));

    expect(rpc).toHaveBeenCalledWith("create_draft_product", {
      ...FIELD_ARGS,
      p_name: "Ürün",
      p_maturity: "beta",
      p_support_email: "destek@ornek.test",
      p_id: PRODUCT_ID,
    });
  });

  it("yanıt kaybolup tekrar basılırsa aynı p_id ile çağırır; aynı ürün döner", async () => {
    rpcResults.create_draft_product = { error: { message: "ağ hatası" } };
    const lost = await save(fresh({ name: "Ürün" }));
    expect(lost.error).toMatch(/kaydedilemedi/);
    expect(lost.product).toBeUndefined();

    rpcResults.create_draft_product = { data: [{ id: PRODUCT_ID, updated_at: V1 }] };
    const again = await save(fresh({ name: "Ürün" }));
    expect(again).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V1 } });

    const ids = rpc.mock.calls.map(([, args]) => (args as { p_id: string }).p_id);
    expect(ids).toEqual([PRODUCT_ID, PRODUCT_ID]);
  });

  it("kullanıcı kimliğini formdan almaz; fonksiyona kullanıcı parametresi gitmez", async () => {
    await save(fresh({ user_id: "baska-kullanici", is_owner: "true" }));
    const args = rpc.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(args).some((k) => /user|owner|actor/.test(k))).toBe(false);
  });

  it("fonksiyon satır döndürmezse genel hata verir", async () => {
    rpcResults.create_draft_product = { data: [] };
    const state = await save(fresh());
    expect(state.error).toMatch(/kaydedilemedi/);
    expect(state.success).toBeUndefined();
  });
});

describe("saveDraft · mevcut taslak", () => {
  it("üye kontrolünden sonra update_draft_product'ı tek çağrıyla, sürümle çağırır", async () => {
    const state = await save(existing({ name: "Yeni ad", technologies: ["t1", "t2"] }));

    expect(state).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V2 } });
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(requireProductCreator).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith("update_draft_product", {
      ...FIELD_ARGS,
      p_name: "Yeni ad",
      p_technologies: ["t1", "t2"],
      p_id: PRODUCT_ID,
      p_updated_at: V1,
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("olgunluk ve destek e-postasını p_maturity ve p_support_email olarak gönderir", async () => {
    hasLiveEligibleLink.mockResolvedValue({ ok: true, data: true });
    await save(existing({ maturity: "live", support_email: "ekip@ornek.test" }));

    expect(rpc).toHaveBeenCalledWith("update_draft_product", {
      ...FIELD_ARGS,
      p_maturity: "live",
      p_support_email: "ekip@ornek.test",
      p_id: PRODUCT_ID,
      p_updated_at: V1,
    });
  });

  it("boş bırakılan olgunluk ve destek e-postası null gider; kayıtlı değer bilinçli silinir", async () => {
    await save(existing({ maturity: "", support_email: "" }));

    expect(rpc).toHaveBeenCalledWith("update_draft_product", {
      ...FIELD_ARGS,
      p_id: PRODUCT_ID,
      p_updated_at: V1,
    });
  });

  it("update_draft_product null dönerse üzerine yazmaz, çakışma mesajı verir", async () => {
    rpcResults.update_draft_product = { data: null };
    const state = await save(existing({ name: "Eski sekmeden" }));
    expect(state.error).toMatch(/daha yeni kaydedilmiş/);
    expect(state.success).toBeUndefined();
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
  });

  it("doğrulama hatasında taslak bilgisini korur ve yazmaz", async () => {
    const state = await save(existing({ category: "yok" }));
    expect(state.fieldErrors?.category).toBeDefined();
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("geçersiz gizli alanları reddeder", async () => {
    for (const fd of [
      form({ product_id: "1; drop", updated_at: V1 }),
      form({ product_id: "", updated_at: "" }),
      form({ product_id: PRODUCT_ID, updated_at: "dün" }),
    ]) {
      const state = await save(fd);
      expect(state.error).toMatch(/Sayfayı yenileyip/);
    }
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(requireProductCreator).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("saveDraft · slug çakışması (AC-1.1.1-06)", () => {
  it("oluşturmada unique ihlalini slug alanına döndürür (ayrıntıda slug)", async () => {
    rpcResults.create_draft_product = {
      error: {
        code: "23505",
        message: "duplicate key",
        details: "Key (slug)=(urun) already exists.",
      },
    };
    const state = await save(fresh({ slug: "urun" }));
    expect(state).toEqual({ fieldErrors: { slug: expect.stringMatching(/kullanılıyor/) } });
  });

  it("güncellemede unique ihlalini slug alanına döndürür (kısıt adında slug)", async () => {
    rpcResults.update_draft_product = {
      error: {
        code: "23505",
        message: 'duplicate key value violates unique constraint "products_slug_key"',
        details: null,
      },
    };
    const state = await save(existing({ slug: "urun" }));
    expect(state.fieldErrors?.slug).toMatch(/kullanılıyor/);
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
  });

  it("slug dışındaki unique ihlalini genel hata olarak döndürür", async () => {
    rpcResults.create_draft_product = {
      error: { code: "23505", message: "duplicate key", details: "Key (id)=(x)" },
    };
    const state = await save(fresh());
    expect(state.fieldErrors).toBeUndefined();
    expect(state.error).toMatch(/kaydedilemedi/);
  });
});

describe("saveDraft · etiket sınırı (veritabanı 23514)", () => {
  // check_product_limits tetikleyicisinin gerçek mesajı (Tech Lead, 5 Ara); adlı kısıt yok.
  const checkViolation = {
    code: "23514",
    message: "bir üründe en fazla 5 teknoloji etiketi olabilir",
    details: null,
  };

  it("oluşturmada technologies alanına anlaşılır hata döner, iç metni göstermez", async () => {
    rpcResults.create_draft_product = { error: checkViolation };
    const state = await save(fresh({ technologies: ["t1"] }));
    expect(state).toEqual({
      fieldErrors: { technologies: "En fazla 5 teknoloji etiketi seçilebilir." },
    });
    expect(JSON.stringify(state)).not.toMatch(/bir üründe en fazla/);
  });

  it("güncellemede de technologies alanına döner, taslak bilgisini korur", async () => {
    rpcResults.update_draft_product = { error: checkViolation };
    const state = await save(existing({ technologies: ["t1"] }));
    expect(state.fieldErrors).toEqual({
      technologies: "En fazla 5 teknoloji etiketi seçilebilir.",
    });
    expect(state.error).toBeUndefined();
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
  });

  it("teknoloji dışındaki 23514'ü genel hata olarak döndürür, iç metni göstermez", async () => {
    rpcResults.create_draft_product = {
      error: {
        code: "23514",
        message: 'new row violates check constraint "products_name_length"',
        details: "Failing row contains (...)",
      },
    };
    const state = await save(fresh({ technologies: ["t1"] }));
    expect(state.fieldErrors).toBeUndefined();
    expect(state.error).toMatch(/kaydedilemedi/);
    expect(JSON.stringify(state)).not.toMatch(/check constraint|products_name_length/);
  });
});

describe("saveDraft · yayından kaldırılmış ürün (AC-2.5.2-01)", () => {
  it("durumu uygulamada denetlemez; unpublished ürün de update_draft_product'a gider", async () => {
    // Durum bilgisi forma gelmez ve okunmaz: draft/unpublished koşulu fonksiyonun içindedir.
    const state = await save(existing({ name: "Kaldırılmış ürün", status: "unpublished" }));
    expect(state).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V2 } });
    expect(rpc).toHaveBeenCalledWith(
      "update_draft_product",
      expect.not.objectContaining({ p_status: expect.anything() }),
    );
    expect(from).not.toHaveBeenCalled();
  });

  it("fonksiyon koşulu tutmazsa (ör. yayındaki ürün) null → çakışma mesajı", async () => {
    rpcResults.update_draft_product = { data: null };
    const state = await save(existing({ name: "Yayındaki ürün" }));
    expect(state.error).toMatch(/artık düzenlenebilir durumda değil/);
  });
});

describe("saveDraft · sprint (T-001 · divizyon-veri #189)", () => {
  it("p_sprint_id her çağrıda gider: sprint_case + seçili sprint → id", async () => {
    await save(fresh({ name: "Ürün", source: "sprint_case", sprint_id: "4" }));
    expect(rpc).toHaveBeenCalledWith(
      "create_draft_product",
      expect.objectContaining({ p_source: "sprint_case", p_sprint_id: 4 }),
    );
  });

  it("kaynak sprint_case değilse formda değer olsa da p_sprint_id null gider", async () => {
    await save(existing({ name: "Ürün", source: "src_a", sprint_id: "4" }));
    expect(rpc).toHaveBeenCalledWith(
      "update_draft_product",
      expect.objectContaining({ p_source: "src_a", p_sprint_id: null }),
    );
  });

  it("listede olmayan sprint RPC'ye gitmez, sprint alanında hata döner", async () => {
    const state = await save(fresh({ name: "Ürün", source: "sprint_case", sprint_id: "99" }));
    expect(state.fieldErrors?.sprint_id).toMatch(/Seçilen sprint geçerli değil/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("DB 23514 'sprint ... henüz başlamadı' → sprint alanında hata; genel hata değil", async () => {
    rpcResults.update_draft_product = {
      error: { code: "23514", message: "sprint bulunamadı ya da henüz başlamadı" },
    };
    const state = await save(existing({ name: "Ürün", source: "sprint_case", sprint_id: "4" }));
    expect(state.fieldErrors?.sprint_id).toMatch(/Seçilen sprint geçerli değil/);
    expect(state.error).toBeUndefined();
  });
});

describe("saveDraft · yetki (AC-1.1.1-09)", () => {
  it("çekirdek katılımcı değilse yazmaz, anlaşılır mesaj döner (fırlatmaz)", async () => {
    requireProductCreator.mockRejectedValue(new Error(PRODUCT_CREATOR_REQUIRED));
    await expect(save(fresh({ name: "Ürün" }))).resolves.toEqual({
      error: PRODUCT_CREATOR_REQUIRED,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("yetki sorgusu hatası yetki reddi gibi gösterilmez", async () => {
    requireProductCreator.mockRejectedValue(new Error("Yetki kontrolü yapılamadı: x"));
    await expect(save(fresh({ name: "Ürün" }))).rejects.toThrow("Yetki kontrolü yapılamadı");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("create_draft_product 42501 + core_participant_required → aynı mesaj", async () => {
    rpcResults.create_draft_product = {
      data: null,
      error: { code: "42501", hint: "core_participant_required", message: "x" },
    };
    const state = await save(fresh({ name: "Ürün" }));
    expect(state.error).toBe(PRODUCT_CREATOR_REQUIRED);
  });

  it("ürün ekibinde değilse güncellemez", async () => {
    requireProductMember.mockRejectedValue(new Error("üye değil"));
    await expect(save(existing())).rejects.toThrow("üye değil");
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([fresh, existing])("oturum yoksa işlemi başlatmadan uyarı döndürür", async (data) => {
    get_session_user.mockResolvedValue(null);
    await expect(save(data())).resolves.toEqual({
      kind: "session_expired",
      error: "Oturumunuz sona erdi, değişiklikleriniz kaydedilemedi",
    });
    expect(get_session_user).toHaveBeenCalledOnce();
    expect(requireUser).not.toHaveBeenCalled();
    expect(requireProductCreator).not.toHaveBeenCalled();
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("saveDraft · olgunluk “Yayında” kuralı (AC-1.4.1-02)", () => {
  it("yeni üründe bağlantı okunmadan live reddedilir; olgunluk alanına hata döner", async () => {
    const state = await save(fresh({ maturity: "live" }));
    expect(state.fieldErrors?.maturity).toMatch(/bağlantısı olmalı/);
    expect(hasLiveEligibleLink).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("uygun bağlantısı olan mevcut üründe live geçer", async () => {
    hasLiveEligibleLink.mockResolvedValue({ ok: true, data: true });
    const state = await save(existing({ maturity: "live" }));
    expect(hasLiveEligibleLink).toHaveBeenCalledWith(PRODUCT_ID);
    expect(state).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V2 } });
  });

  it("live seçili üründen bağlantı sonradan kalktıysa kayıt reddedilir, seçim sessizce silinmez", async () => {
    hasLiveEligibleLink.mockResolvedValue({ ok: true, data: false });
    const state = await save(existing({ maturity: "live" }));
    expect(state.fieldErrors?.maturity).toMatch(/bağlantısı olmalı/);
    expect(state.product).toEqual({ id: PRODUCT_ID, updated_at: V1 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("bağlantılar okunamazsa kayıt yapılmaz, genel hata döner", async () => {
    hasLiveEligibleLink.mockResolvedValue({
      ok: false,
      error: "Ürün bağlantıları şu an okunamadı.",
    });
    const state = await save(existing({ maturity: "beta" }));
    expect(state.error).toMatch(/okunamadı/);
    expect(rpc).not.toHaveBeenCalled();
  });

  describe("tanıtım videosu (T-157)", () => {
    const VIDEO = "https://vimeo.com/123456";

    it("Animasyon kategorisinde geçerli video live'ı açar", async () => {
      getProductVideoUrl.mockResolvedValue({ ok: true, data: VIDEO });
      const state = await save(existing({ maturity: "live", category: "cat_anim" }));
      expect(getProductVideoUrl).toHaveBeenCalledWith(PRODUCT_ID);
      expect(state).toEqual({ success: true, product: { id: PRODUCT_ID, updated_at: V2 } });
    });

    it("birimsiz (Yazılım sayılan) kategoride video live'ı açmaz", async () => {
      getProductVideoUrl.mockResolvedValue({ ok: true, data: VIDEO });
      const state = await save(existing({ maturity: "live", category: "cat_a" }));
      expect(state.fieldErrors?.maturity).toMatch(/Google Play bağlantısı olmalı/);
      expect(rpc).not.toHaveBeenCalled();
    });

    it("Animasyon'da video yoksa hata metni videoyu da anar", async () => {
      const state = await save(existing({ maturity: "live", category: "cat_anim" }));
      expect(state.fieldErrors?.maturity).toMatch(/tanıtım videosu olmalı/);
      expect(rpc).not.toHaveBeenCalled();
    });

    it("video okunamazsa kayıt yapılmaz", async () => {
      getProductVideoUrl.mockResolvedValue({ ok: false, error: "Ürün bilgileri şu an okunamadı." });
      const state = await save(existing({ maturity: "beta" }));
      expect(state.error).toMatch(/okunamadı/);
      expect(rpc).not.toHaveBeenCalled();
    });
  });
});

describe("saveDraft · destek e-postası (AC-1.3.2-02)", () => {
  it("geçersiz biçim kaydı engeller, hata e-posta alanına döner", async () => {
    const state = await save(fresh({ support_email: "yanlis" }));
    expect(state.fieldErrors?.support_email).toBeDefined();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("checkDraftTarget", () => {
  const found = (status: string) => ({
    ok: true,
    data: { kind: "found", product: { id: PRODUCT_ID, status, updated_at: V1 } },
  });

  it.each(["draft", "unpublished"])("%s durumundaki ürünü düzenlenebilir sayar", async (status) => {
    get_product_for_edit.mockResolvedValue(found(status));
    expect(await checkDraftTarget(PRODUCT_ID)).toBe("editable");
  });

  it.each(["pending_review", "published", "archived"])(
    "%s durumundaki ürünü düzenlenemez sayar",
    async (status) => {
      get_product_for_edit.mockResolvedValue(found(status));
      expect(await checkDraftTarget(PRODUCT_ID)).toBe("gone");
    },
  );

  it("bulunamayan ya da erişilemeyen ürünü düzenlenemez sayar", async () => {
    get_product_for_edit.mockResolvedValue({ ok: true, data: { kind: "not_found" } });
    expect(await checkDraftTarget(PRODUCT_ID)).toBe("gone");
  });

  it("okuma hatasında ve oturum yokken karar vermez", async () => {
    get_product_for_edit.mockResolvedValue({ ok: false, error: "Ürün okunamadı." });
    expect(await checkDraftTarget(PRODUCT_ID)).toBe("unknown");

    get_session_user.mockResolvedValue(null);
    get_product_for_edit.mockClear();
    expect(await checkDraftTarget(PRODUCT_ID)).toBe("unknown");
    expect(get_product_for_edit).not.toHaveBeenCalled();
  });
});
