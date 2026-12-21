import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RevisionActionState } from "./revision-types";
import { MATURITY_LIVE_LOCKED_ERROR } from "./schemas";

// Sunucu modülleri ve bağımlılıklar taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));

const requireProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProductMember: (id: string) => requireProductMember(id),
}));

const SUPABASE = { marker: "server-client" };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => SUPABASE }));

const refresh = vi.fn();
const revalidateTag = vi.fn();
const updateTag = vi.fn();
vi.mock("next/cache", () => ({
  refresh: () => refresh(),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
  updateTag: (...a: unknown[]) => updateTag(...a),
}));

const listProductFormOptions = vi.fn();
const hasLiveEligibleLink = vi.fn();
vi.mock("./queries", () => ({
  listProductFormOptions: () => listProductFormOptions(),
  hasLiveEligibleLink: (id: string) => hasLiveEligibleLink(id),
}));

const getPublishedRevisionValues = vi.fn();
const getOpenRevision = vi.fn();
vi.mock("./revision-queries", () => ({
  getPublishedRevisionValues: (id: string) => getPublishedRevisionValues(id),
  getOpenRevision: (id: string) => getOpenRevision(id),
}));

const saveProductRevision = vi.fn();
const submitProductRevision = vi.fn();
const withdrawProductRevision = vi.fn();
const setProductMaturity = vi.fn();
vi.mock("./revision-rpc", () => ({
  saveProductRevision: (...a: unknown[]) => saveProductRevision(...a),
  submitProductRevision: (...a: unknown[]) => submitProductRevision(...a),
  withdrawProductRevision: (...a: unknown[]) => withdrawProductRevision(...a),
  setProductMaturity: (...a: unknown[]) => setProductMaturity(...a),
}));

const checkLink = vi.fn();
vi.mock("@/shared/link-check/link-check", () => ({
  checkLink: (type: string, url: string) => checkLink(type, url),
}));

const { saveRevision, submitRevision, withdrawRevision, setPublishedMaturity } =
  await import("./revision-actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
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
  maturity_levels: [
    { value: "beta", label: "Beta", description: null },
    { value: "live", label: "Yayında", description: null },
  ],
};

const SUMMARY = "Kampüste yolunu bulmak için harita.";
const DESCRIPTION = "a".repeat(300);

const PUBLISHED = {
  id: PRODUCT_ID,
  status: "published",
  updated_at: V1,
  slug: "kampus-rehberi",
  maturity: "beta",
  values: {
    name: "Kampüs Rehberi",
    summary: SUMMARY,
    description: DESCRIPTION,
    category: "cat_a",
    platforms: ["plat_a"],
    source: "src_a",
    partner_id: null,
    support_email: null,
    video_url: "https://youtu.be/x",
    technologies: ["t1"],
    images: [],
    links: [{ link_type: "live_demo", title: "Demo", url: "https://demo.example.com" }],
  },
};

const PROPOSED_LINKS = [
  {
    link_type: "play_store",
    title: "Play",
    url: "https://play.google.com/store/apps/details?id=x",
  },
  { link_type: "source_code", title: "Kod", url: "https://git.example.com/urun" },
];

const imageKey = (n: number) =>
  `${PRODUCT_ID}/00000000-0000-4000-8000-${String(n).padStart(12, "0")}.webp`;
const PROPOSED_IMAGES = [
  { storage_key: imageKey(1), kind: "cover", position: 0 },
  { storage_key: imageKey(2), kind: "gallery", position: 1 },
  { storage_key: imageKey(3), kind: "gallery", position: 2 },
];

const OPEN_DRAFT = {
  id: REVISION_ID,
  product_id: PRODUCT_ID,
  status: "draft",
  changes: { name: "Yeni Ad" },
  changed_fields: ["name"],
  submitted_at: null,
  updated_at: V1,
};

function form(values: Record<string, string | string[]>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) =>
    Array.isArray(v) ? v.forEach((item) => fd.append(k, item)) : fd.set(k, v),
  );
  return fd;
}

/** Yayındaki değerlerle dolu ürün formu; slug disabled olduğu için gönderilmez. */
const productForm = (overrides: Record<string, string | string[]> = {}) =>
  form({
    product_id: PRODUCT_ID,
    revision_updated_at: "",
    name: "Kampüs Rehberi",
    summary: SUMMARY,
    description: DESCRIPTION,
    category: "cat_a",
    platforms: ["plat_a"],
    source: "src_a",
    technologies: ["t1"],
    ...overrides,
  });

const empty = {} as RevisionActionState;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "user-session" });
  requireProductMember.mockResolvedValue(undefined);
  listProductFormOptions.mockResolvedValue({ ok: true, data: OPTIONS });
  hasLiveEligibleLink.mockResolvedValue({ ok: true, data: false });
  getPublishedRevisionValues.mockResolvedValue({
    ok: true,
    data: { kind: "found", product: PUBLISHED },
  });
  getOpenRevision.mockResolvedValue({ ok: true, data: OPEN_DRAFT });
  saveProductRevision.mockResolvedValue({ ok: true, data: { id: REVISION_ID, updated_at: V2 } });
  submitProductRevision.mockResolvedValue({ ok: true, data: { id: REVISION_ID, updated_at: V2 } });
  withdrawProductRevision.mockResolvedValue({ ok: true, data: null });
  setProductMaturity.mockResolvedValue({ ok: true, data: V2 });
});

describe("saveRevision", () => {
  it("yalnızca değişen alanları kaydeder, yeni revizyon sürümünü döner", async () => {
    const state = await saveRevision(empty, productForm({ name: "Yeni Ad" }));

    expect(requireUser).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(saveProductRevision).toHaveBeenCalledExactlyOnceWith(SUPABASE, PRODUCT_ID, null, {
      name: "Yeni Ad",
    });
    expect(state).toEqual({
      success: true,
      revision: { id: REVISION_ID, updated_at: V2 },
      hasChanges: true,
    });
    expect(refresh).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("açık taslak revizyonun sürümüyle kaydeder", async () => {
    await saveRevision(
      empty,
      productForm({ revision_updated_at: V1, summary: `${SUMMARY} Yeni.` }),
    );
    expect(saveProductRevision.mock.calls[0][2]).toBe(V1);
    expect(saveProductRevision.mock.calls[0][3]).toEqual({ summary: `${SUMMARY} Yeni.` });
  });

  it("slug ve maturity changes'e girmez; slug gönderilmese de doğrulama geçer", async () => {
    const state = await saveRevision(
      empty,
      productForm({ name: "Yeni Ad", slug: "baska-adres", maturity: "live" }),
    );
    expect(state.success).toBe(true);
    const changes = saveProductRevision.mock.calls[0][3];
    expect(changes).not.toHaveProperty("slug");
    expect(changes).not.toHaveProperty("maturity");
  });

  it("tüm değişiklikler geri alınmış taslakta hasChanges false döner", async () => {
    const state = await saveRevision(empty, productForm({ revision_updated_at: V1 }));
    expect(state).toMatchObject({ success: true, hasChanges: false });
  });

  it("formdaki video_url yok sayılır: video bağlantılar ekranından gelir", async () => {
    await saveRevision(empty, productForm({ name: "Yeni Ad", video_url: "https://loom.com/y" }));
    expect(saveProductRevision.mock.calls[0][3]).toEqual({ name: "Yeni Ad" });
  });

  it("taslaktaki bağlantı ve video önerisi metin kaydında korunur (K-5, T-009)", async () => {
    getOpenRevision.mockResolvedValue({
      ok: true,
      data: {
        ...OPEN_DRAFT,
        changes: { links: PROPOSED_LINKS, video_url: null },
        changed_fields: ["video_url", "links"],
      },
    });
    const state = await saveRevision(
      empty,
      productForm({ revision_updated_at: V1, name: "Yeni Ad" }),
    );
    expect(saveProductRevision).toHaveBeenCalledWith(SUPABASE, PRODUCT_ID, V1, {
      name: "Yeni Ad",
      video_url: null,
      links: PROPOSED_LINKS,
    });
    expect(state.hasChanges).toBe(true);
  });

  it("açık revizyon yokken değişiklik yoksa revizyon açmaz", async () => {
    const state = await saveRevision(empty, productForm());
    expect(state.error).toMatch(/Kaydedilecek değişiklik yok/);
    expect(saveProductRevision).not.toHaveBeenCalled();
  });

  it("açık taslakta tüm değişiklikler geri alındıysa boş changes kaydedilir", async () => {
    await saveRevision(empty, productForm({ revision_updated_at: V1 }));
    expect(saveProductRevision).toHaveBeenCalledWith(SUPABASE, PRODUCT_ID, V1, {});
  });

  describe("görsel önerisi (T-008)", () => {
    it("taslaktaki images metin kaydında aynen korunur", async () => {
      getOpenRevision.mockResolvedValue({
        ok: true,
        data: { ...OPEN_DRAFT, changes: { images: PROPOSED_IMAGES }, changed_fields: ["images"] },
      });
      const state = await saveRevision(
        empty,
        productForm({ revision_updated_at: V1, name: "Yeni Ad" }),
      );
      expect(saveProductRevision.mock.calls[0][3]).toEqual({
        name: "Yeni Ad",
        images: PROPOSED_IMAGES,
      });
      expect(state).toMatchObject({ success: true, hasChanges: true });
    });

    it("metin değişiklikleri geri alınsa da images varsa hasChanges true", async () => {
      getOpenRevision.mockResolvedValue({
        ok: true,
        data: { ...OPEN_DRAFT, changes: { images: PROPOSED_IMAGES }, changed_fields: ["images"] },
      });
      const state = await saveRevision(empty, productForm({ revision_updated_at: V1 }));
      expect(saveProductRevision.mock.calls[0][3]).toEqual({ images: PROPOSED_IMAGES });
      expect(state).toMatchObject({ success: true, hasChanges: true });
    });

    it("incelemedeki revizyonun görselleri taşınmaz (kayıt zaten çakışır)", async () => {
      getOpenRevision.mockResolvedValue({
        ok: true,
        data: { ...OPEN_DRAFT, status: "pending", changes: { images: PROPOSED_IMAGES } },
      });
      await saveRevision(empty, productForm({ revision_updated_at: V1, name: "Yeni Ad" }));
      expect(saveProductRevision.mock.calls[0][3]).toEqual({ name: "Yeni Ad" });
    });

    it("22023: taşınan görsel listesi geçersizse görsel mesajı", async () => {
      getOpenRevision.mockResolvedValue({
        ok: true,
        data: { ...OPEN_DRAFT, changes: { images: PROPOSED_IMAGES }, changed_fields: ["images"] },
      });
      saveProductRevision.mockResolvedValue({
        ok: false,
        kind: "rpc",
        error: { code: "22023", message: "görsel dosyası bulunamadı" },
      });
      const state = await saveRevision(
        empty,
        productForm({ revision_updated_at: V1, name: "Yeni Ad" }),
      );
      expect(state.error).toMatch(/görsel listesi geçersiz/);
    });

    it("22023: taşınan bağlantı/video önerisi geçersizse bağlantı mesajı (#193)", async () => {
      getOpenRevision.mockResolvedValue({
        ok: true,
        data: { ...OPEN_DRAFT, changes: { video_url: null }, changed_fields: ["video_url"] },
      });
      saveProductRevision.mockResolvedValue({
        ok: false,
        kind: "rpc",
        error: { code: "22023", message: "Tanıtım videosu geçersiz" },
      });
      const state = await saveRevision(
        empty,
        productForm({ revision_updated_at: V1, name: "Yeni Ad" }),
      );
      expect(state.error).toMatch(/bağlantı ya da video önerisi geçersiz/);
    });

    it("22023: yalnızca metin değişikliğinde genel mesaj", async () => {
      saveProductRevision.mockResolvedValue({
        ok: false,
        kind: "rpc",
        error: { code: "22023", message: "x" },
      });
      const state = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
      expect(state.error).toMatch(/kurallara uymuyor/);
    });

    it("açık revizyon okunamazsa kayıt yapılmaz", async () => {
      getOpenRevision.mockResolvedValue({ ok: false, error: "Okunamadı." });
      const state = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
      expect(state.error).toBe("Okunamadı.");
      expect(saveProductRevision).not.toHaveBeenCalled();
    });
  });

  it("gönderim seviyesi doğrulama: zorunlu alan ve alt sınır", async () => {
    const state = await saveRevision(empty, productForm({ name: "", summary: "kısa" }));
    expect(state.fieldErrors).toMatchObject({
      name: expect.stringMatching(/zorunlu/),
      summary: expect.stringMatching(/en az/),
    });
    expect(saveProductRevision).not.toHaveBeenCalled();
  });

  it("sabit liste dışı kod reddedilir", async () => {
    const state = await saveRevision(empty, productForm({ category: "uydurma" }));
    expect(state.fieldErrors?.category).toBeDefined();
    expect(saveProductRevision).not.toHaveBeenCalled();
  });

  it.each(["draft", "pending_review", "unpublished", "archived"])(
    "%s üründe kayıt yapılmaz",
    async (status) => {
      getPublishedRevisionValues.mockResolvedValue({
        ok: true,
        data: { kind: "found", product: { ...PUBLISHED, status } },
      });
      const state = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
      expect(state.error).toMatch(/yayında değil/);
      expect(saveProductRevision).not.toHaveBeenCalled();
    },
  );

  it("bulunamayan ürün", async () => {
    getPublishedRevisionValues.mockResolvedValue({ ok: true, data: { kind: "not_found" } });
    const state = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
    expect(state.error).toBe("Ürün bulunamadı.");
  });

  it("geçersiz gizli alanlar: yetki sorgusuna gitmeden hata", async () => {
    const state = await saveRevision(empty, productForm({ product_id: "abc" }));
    expect(state.error).toMatch(/Form bilgisi geçersiz/);
    expect(requireUser).toHaveBeenCalledWith("/products");
    expect(requireProductMember).not.toHaveBeenCalled();
  });

  it("yetki reddi akışı durdurur", async () => {
    requireProductMember.mockRejectedValue(new Error("NEXT_HTTP_ERROR_FALLBACK;403"));
    await expect(saveRevision(empty, productForm({ name: "Yeni Ad" }))).rejects.toThrow();
    expect(saveProductRevision).not.toHaveBeenCalled();
  });

  it("yayındaki slug geçersizse ne yapılacağını söyleyen hata döner", async () => {
    getPublishedRevisionValues.mockResolvedValue({
      ok: true,
      data: { kind: "found", product: { ...PUBLISHED, slug: null } },
    });
    const state = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
    expect(state.fieldErrors?.slug).toMatch(/yayındaki değeriyle geçersiz.*Program Ekibi/);
    expect(saveProductRevision).not.toHaveBeenCalled();

    getPublishedRevisionValues.mockResolvedValue({
      ok: true,
      data: { kind: "found", product: { ...PUBLISHED, slug: "Geçersiz Adres" } },
    });
    const invalid = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
    expect(invalid.fieldErrors?.slug).toMatch(/Program Ekibi/);
  });

  it("çakışma (boş sonuç ya da 23505) anlaşılır mesaj döner (AC-1.1.5-06)", async () => {
    saveProductRevision.mockResolvedValueOnce({ ok: false, kind: "conflict" });
    const conflict = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
    expect(conflict.error).toMatch(/Üzerine yazılmadı/);

    saveProductRevision.mockResolvedValueOnce({
      ok: false,
      kind: "rpc",
      error: { code: "23505", message: "duplicate key" },
    });
    const race = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
    expect(race.error).toMatch(/Üzerine yazılmadı/);
  });

  it("diğer hatalar loglanır, iç ayrıntı kullanıcıya gösterilmez", async () => {
    saveProductRevision.mockResolvedValue({
      ok: false,
      kind: "rpc",
      error: { code: "XX000", message: "iç hata ayrıntısı" },
    });
    const state = await saveRevision(empty, productForm({ name: "Yeni Ad" }));
    expect(state.error).toBe("Güncelleme şu an kaydedilemedi. Lütfen tekrar deneyin.");
    expect(console.error).toHaveBeenCalled();
  });
});

describe("submitRevision", () => {
  const ref = (overrides: Record<string, string> = {}) =>
    form({
      product_id: PRODUCT_ID,
      revision_id: REVISION_ID,
      revision_updated_at: V1,
      ...overrides,
    });

  it("açık taslağı sürümüyle gönderir", async () => {
    const state = await submitRevision(empty, ref());
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(submitProductRevision).toHaveBeenCalledExactlyOnceWith(SUPABASE, {
      id: REVISION_ID,
      updated_at: V1,
    });
    expect(state).toEqual({
      success: true,
      revision: { id: REVISION_ID, updated_at: V2 },
      hasChanges: true,
    });
    expect(refresh).toHaveBeenCalledOnce();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("değişikliksiz taslak gönderilmez", async () => {
    getOpenRevision.mockResolvedValue({
      ok: true,
      data: { ...OPEN_DRAFT, changes: {}, changed_fields: [] },
    });
    const state = await submitRevision(empty, ref());
    expect(state.error).toMatch(/Gönderilecek değişiklik yok/);
    expect(submitProductRevision).not.toHaveBeenCalled();
  });

  it.each([
    ["açık revizyon yok", null],
    ["başka revizyon", { ...OPEN_DRAFT, id: "00000000-0000-4000-8000-000000000099" }],
    ["zaten gönderilmiş", { ...OPEN_DRAFT, status: "pending" }],
  ])("%s → çakışma", async (_label, data) => {
    getOpenRevision.mockResolvedValue({ ok: true, data });
    const state = await submitRevision(empty, ref());
    expect(state.error).toMatch(/Gönderilmedi/);
    expect(submitProductRevision).not.toHaveBeenCalled();
  });

  describe("bağlantı önerisi (T-009 · AC-1.2.2-01, 06)", () => {
    const withLinks = (links: unknown[]) =>
      getOpenRevision.mockResolvedValue({
        ok: true,
        data: { ...OPEN_DRAFT, changes: { links }, changed_fields: ["links"] },
      });

    it("önerilen demo/mağaza bağlantısına erişilebiliyorsa gönderilir", async () => {
      withLinks(PROPOSED_LINKS);
      checkLink.mockResolvedValue("ok");
      const state = await submitRevision(empty, ref());
      expect(checkLink).toHaveBeenCalledExactlyOnceWith(
        "play_store",
        "https://play.google.com/store/apps/details?id=x",
      );
      expect(state.success).toBe(true);
    });

    it("demo/mağaza bağlantısı yoksa gönderilmez", async () => {
      withLinks([PROPOSED_LINKS[1]]);
      const state = await submitRevision(empty, ref());
      expect(state.error).toMatch(/en az 1 Canlı Demo, App Store ya da Play Store/);
      expect(checkLink).not.toHaveBeenCalled();
      expect(submitProductRevision).not.toHaveBeenCalled();
    });

    it("hiçbirine erişilemiyorsa gönderilmez", async () => {
      withLinks(PROPOSED_LINKS);
      checkLink.mockResolvedValue("failed");
      const state = await submitRevision(empty, ref());
      expect(state.error).toMatch(/hiçbirine erişilemedi/);
      expect(submitProductRevision).not.toHaveBeenCalled();
    });

    it("bağlantılar değişmediyse kontrol yapılmaz", async () => {
      await submitRevision(empty, ref());
      expect(checkLink).not.toHaveBeenCalled();
      expect(submitProductRevision).toHaveBeenCalledOnce();
    });
  });

  it("eksik görsel önerisi (1 kapak, 2–8 galeri) gönderilmez (AC-1.2.1-07)", async () => {
    getOpenRevision.mockResolvedValue({
      ok: true,
      data: {
        ...OPEN_DRAFT,
        changes: { images: PROPOSED_IMAGES.slice(0, 2) },
        changed_fields: ["images"],
      },
    });
    const state = await submitRevision(empty, ref());
    expect(state.error).toMatch(/1 kapak ve 2–8 galeri/);
    expect(submitProductRevision).not.toHaveBeenCalled();
  });

  it("tam görsel önerisi ve yalnızca images değişikliği gönderilir", async () => {
    getOpenRevision.mockResolvedValue({
      ok: true,
      data: { ...OPEN_DRAFT, changes: { images: PROPOSED_IMAGES }, changed_fields: ["images"] },
    });
    const state = await submitRevision(empty, ref());
    expect(state.success).toBe(true);
  });

  it("veritabanı 22023: önerilen anahtara göre görsel, bağlantı ya da genel mesaj", async () => {
    const rejected = { ok: false, kind: "rpc", error: { code: "22023", message: "x" } };
    const withChanges = (changes: Record<string, unknown>) =>
      getOpenRevision.mockResolvedValueOnce({
        ok: true,
        data: { ...OPEN_DRAFT, changes, changed_fields: Object.keys(changes) },
      });
    checkLink.mockResolvedValue("ok");

    withChanges({ images: PROPOSED_IMAGES });
    submitProductRevision.mockResolvedValueOnce(rejected);
    expect((await submitRevision(empty, ref())).error).toMatch(/1 kapak ve 2–8 galeri/);

    withChanges({ links: PROPOSED_LINKS });
    submitProductRevision.mockResolvedValueOnce(rejected);
    expect((await submitRevision(empty, ref())).error).toMatch(/en az 1 Canlı Demo/);

    withChanges({ name: "Yeni Ad" });
    submitProductRevision.mockResolvedValueOnce(rejected);
    expect((await submitRevision(empty, ref())).error).toMatch(/görseller \(1 kapak/);
  });

  it("sürüm çakışması ve hata", async () => {
    submitProductRevision.mockResolvedValueOnce({ ok: false, kind: "conflict" });
    expect((await submitRevision(empty, ref())).error).toMatch(/Gönderilmedi/);

    submitProductRevision.mockResolvedValueOnce({
      ok: false,
      kind: "rpc",
      error: { code: "XX000", message: "x" },
    });
    expect((await submitRevision(empty, ref())).error).toMatch(/incelemeye gönderilemedi/);
  });

  it("yetki reddi akışı durdurur", async () => {
    requireProductMember.mockRejectedValue(new Error("NEXT_HTTP_ERROR_FALLBACK;403"));
    await expect(submitRevision(empty, ref())).rejects.toThrow();
    expect(getOpenRevision).not.toHaveBeenCalled();
    expect(submitProductRevision).not.toHaveBeenCalled();
  });

  it.each(["draft", "pending_review", "unpublished", "archived"])(
    "%s üründe gönderilmez",
    async (status) => {
      getPublishedRevisionValues.mockResolvedValue({
        ok: true,
        data: { kind: "found", product: { ...PUBLISHED, status } },
      });
      const state = await submitRevision(empty, ref());
      expect(state.error).toMatch(/yayında değil/);
      expect(submitProductRevision).not.toHaveBeenCalled();
    },
  );

  it("bulunamayan ürün", async () => {
    getPublishedRevisionValues.mockResolvedValue({ ok: true, data: { kind: "not_found" } });
    expect((await submitRevision(empty, ref())).error).toBe("Ürün bulunamadı.");
    expect(submitProductRevision).not.toHaveBeenCalled();
  });

  it("sürümsüz form geçersiz", async () => {
    const state = await submitRevision(empty, ref({ revision_updated_at: "" }));
    expect(state.error).toMatch(/Form bilgisi geçersiz/);
    expect(requireProductMember).not.toHaveBeenCalled();
  });
});

describe("withdrawRevision", () => {
  const ref = form({ product_id: PRODUCT_ID, revision_id: REVISION_ID });

  beforeEach(() => {
    getOpenRevision.mockResolvedValue({ ok: true, data: { ...OPEN_DRAFT, status: "pending" } });
  });

  it("incelemedeki revizyonu geri çeker", async () => {
    const state = await withdrawRevision({}, ref);
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(withdrawProductRevision).toHaveBeenCalledExactlyOnceWith(SUPABASE, REVISION_ID);
    expect(state).toEqual({ success: true });
    expect(refresh).toHaveBeenCalledOnce();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("taslak revizyon geri çekilmez (vazgeç yok)", async () => {
    getOpenRevision.mockResolvedValue({ ok: true, data: OPEN_DRAFT });
    const state = await withdrawRevision({}, ref);
    expect(state.error).toMatch(/karar verildi ya da/);
    expect(withdrawProductRevision).not.toHaveBeenCalled();
  });

  it("aynı anda karar verildiyse anlaşılır mesaj (AC-1.1.5-06)", async () => {
    getOpenRevision.mockResolvedValueOnce({ ok: true, data: null });
    expect((await withdrawRevision({}, ref)).error).toMatch(/az önce karar verildi/);

    withdrawProductRevision.mockResolvedValueOnce({ ok: false, kind: "conflict" });
    expect((await withdrawRevision({}, ref)).error).toMatch(/az önce karar verildi/);
  });

  it("yetki reddi akışı durdurur", async () => {
    requireProductMember.mockRejectedValue(new Error("NEXT_HTTP_ERROR_FALLBACK;403"));
    await expect(withdrawRevision({}, ref)).rejects.toThrow();
    expect(getOpenRevision).not.toHaveBeenCalled();
    expect(withdrawProductRevision).not.toHaveBeenCalled();
  });

  it.each(["draft", "pending_review", "unpublished", "archived"])(
    "%s üründe geri çekilmez",
    async (status) => {
      getPublishedRevisionValues.mockResolvedValue({
        ok: true,
        data: { kind: "found", product: { ...PUBLISHED, status } },
      });
      expect((await withdrawRevision({}, ref)).error).toMatch(/yayında değil/);
      expect(withdrawProductRevision).not.toHaveBeenCalled();
    },
  );

  it("hata loglanır", async () => {
    withdrawProductRevision.mockResolvedValue({
      ok: false,
      kind: "rpc",
      error: { code: "XX000", message: "x" },
    });
    expect((await withdrawRevision({}, ref)).error).toMatch(/geri çekilemedi/);
    expect(console.error).toHaveBeenCalled();
  });
});

describe("setPublishedMaturity", () => {
  const maturityForm = (maturity: string) =>
    form({ product_id: PRODUCT_ID, product_updated_at: V1, maturity });

  it("seviyeyi incelemesiz, ürünün sürümüne koşullu yazar; yeni sürümü döner (Ö-2)", async () => {
    const state = await setPublishedMaturity({}, maturityForm("beta"));
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(setProductMaturity).toHaveBeenCalledExactlyOnceWith(SUPABASE, PRODUCT_ID, "beta", V1);
    expect(state).toEqual({ success: true, updatedAt: V2 });
    expect(refresh).toHaveBeenCalledOnce();
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
  });

  it("'Yayında' uygun bağlantı yoksa reddedilir, varsa yazılır (AC-1.4.1-02)", async () => {
    const locked = await setPublishedMaturity({}, maturityForm("live"));
    expect(locked.fieldErrors?.maturity).toMatch(/canlı demo/);
    expect(setProductMaturity).not.toHaveBeenCalled();

    hasLiveEligibleLink.mockResolvedValue({ ok: true, data: true });
    const allowed = await setPublishedMaturity({}, maturityForm("live"));
    expect(allowed.success).toBe(true);
    expect(hasLiveEligibleLink).toHaveBeenCalledWith(PRODUCT_ID);
  });

  it("boş seçim seviyeyi kaldırır (null); liste ve bağlantı kontrolüne gerek yok", async () => {
    const state = await setPublishedMaturity({}, maturityForm(""));
    expect(state).toEqual({ success: true, updatedAt: V2 });
    expect(setProductMaturity).toHaveBeenCalledExactlyOnceWith(SUPABASE, PRODUCT_ID, null, V1);
    expect(hasLiveEligibleLink).not.toHaveBeenCalled();

    setProductMaturity.mockClear();
    await setPublishedMaturity({}, form({ product_id: PRODUCT_ID, product_updated_at: V1 }));
    expect(setProductMaturity).toHaveBeenCalledExactlyOnceWith(SUPABASE, PRODUCT_ID, null, V1);
  });

  it("listede olmayan seviye", async () => {
    expect((await setPublishedMaturity({}, maturityForm("uydurma"))).fieldErrors?.maturity).toMatch(
      /Listeden/,
    );
    expect(setProductMaturity).not.toHaveBeenCalled();
  });

  it("yayında olmayan üründe yazılmaz", async () => {
    getPublishedRevisionValues.mockResolvedValue({
      ok: true,
      data: { kind: "found", product: { ...PUBLISHED, status: "draft" } },
    });
    expect((await setPublishedMaturity({}, maturityForm("beta"))).error).toMatch(/yayında değil/);
    expect(setProductMaturity).not.toHaveBeenCalled();
  });

  it("çakışma (sürüm koşulu tutmadı) ve hata", async () => {
    setProductMaturity.mockResolvedValueOnce({ ok: false, kind: "conflict" });
    const conflict = await setPublishedMaturity({}, maturityForm("beta"));
    expect(conflict.error).toMatch(/başka biri ürünü daha yeni kaydetmiş/);
    expect(conflict.error).toMatch(/Üzerine yazılmadı; sayfayı yenileyip/);
    expect(conflict.updatedAt).toBeUndefined();
    expect(refresh).not.toHaveBeenCalled();

    setProductMaturity.mockResolvedValueOnce({
      ok: false,
      kind: "rpc",
      error: { code: "XX000", message: "x" },
    });
    expect((await setPublishedMaturity({}, maturityForm("beta"))).error).toMatch(
      /şu an kaydedilemedi/,
    );
  });

  it("veritabanı 23514 (bağlantısız 'Yayında') olgunluk alanında kilit mesajı olarak döner", async () => {
    hasLiveEligibleLink.mockResolvedValue({ ok: true, data: true });
    setProductMaturity.mockResolvedValueOnce({
      ok: false,
      kind: "rpc",
      error: { code: "23514", message: "iç metin" },
    });
    const state = await setPublishedMaturity({}, maturityForm("live"));
    expect(state.fieldErrors?.maturity).toBe(MATURITY_LIVE_LOCKED_ERROR);
    expect(state.error).toBeUndefined();
    expect(JSON.stringify(state)).not.toMatch(/iç metin/);
    expect(refresh).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("geçersiz ürün id'si", async () => {
    const state = await setPublishedMaturity(
      {},
      form({ product_id: "x", product_updated_at: V1, maturity: "beta" }),
    );
    expect(state.error).toMatch(/Form bilgisi geçersiz/);
    expect(requireUser).toHaveBeenCalledWith("/products");
    expect(requireProductMember).not.toHaveBeenCalled();
  });

  it.each([[{}], [{ product_updated_at: "" }], [{ product_updated_at: "dün" }]])(
    "ürünün sürümü eksik ya da geçersizse yazılmaz (%j)",
    async (extra) => {
      const state = await setPublishedMaturity(
        {},
        form({ product_id: PRODUCT_ID, maturity: "beta", ...extra }),
      );
      expect(state.error).toMatch(/Form bilgisi geçersiz/);
      expect(requireUser).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
      expect(requireProductMember).not.toHaveBeenCalled();
      expect(setProductMaturity).not.toHaveBeenCalled();
    },
  );
});
