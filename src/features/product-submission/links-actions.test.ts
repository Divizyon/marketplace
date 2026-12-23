import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri ve bağımlılıklar taklit edilir; veritabanına ve ağa gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));

const requireProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProductMember: (id: string) => requireProductMember(id),
}));

const listLinkTypeOptions = vi.fn();
const listProductLinks = vi.fn();
vi.mock("./links-queries", () => ({
  listLinkTypeOptions: () => listLinkTypeOptions(),
  listProductLinks: (id: string) => listProductLinks(id),
}));

const checkLink = vi.fn();
vi.mock("@/shared/link-check/link-check", () => ({
  checkLink: (type: string, url: string) => checkLink(type, url),
}));

/** Fonksiyon adına göre RPC sonucu. Tablolara doğrudan yazım beklenmez: `from` çağrılırsa test düşer. */
let rpcResults: Record<string, { data?: unknown; error?: unknown }>;
let rpcResultFor: ((name: string, args: Record<string, unknown>) => unknown) | null;
const rpc = vi.fn();
const from = vi.fn((table: string) => {
  throw new Error(`beklenmeyen tablo erişimi: ${table}`);
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      from,
      rpc: (name: string, args: Record<string, unknown>) => {
        rpc(name, args);
        if (rpcResultFor) return Promise.resolve(rpcResultFor(name, args));
        const result = rpcResults[name] ?? {};
        return Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
      },
    }),
  }),
}));

const getPublishedRevisionValues = vi.fn();
const getOpenRevision = vi.fn();
vi.mock("./revision-queries", () => ({
  getPublishedRevisionValues: (id: string) => getPublishedRevisionValues(id),
  getOpenRevision: (id: string) => getOpenRevision(id),
}));

const saveProductRevision = vi.fn();
vi.mock("./revision-rpc", () => ({
  saveProductRevision: (...a: unknown[]) => saveProductRevision(...a),
}));

const { checkProductLinks, checkRevisionLinks, saveProductLinks, saveProductLinksRevision } =
  await import("./links-actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const V1 = "2026-12-05T10:00:00.000000+00:00";
const V2 = "2026-12-05T10:05:00.000000+00:00";
const CHECKED_AT = "2026-12-05T10:06:00.000000+00:00";

const OPTIONS = [
  { value: "live_demo", label: "Canlı Demo" },
  { value: "app_store", label: "App Store" },
  { value: "play_store", label: "Play Store" },
  { value: "source_code", label: "Kaynak Kod" },
  { value: "docs", label: "Dokümantasyon" },
];

const SAVED_LINKS = [
  {
    link_type: "live_demo",
    title: "Demo",
    url: "https://demo.example.com",
    check_status: null,
    checked_at: null,
  },
  {
    link_type: "source_code",
    title: "Kod",
    url: "https://git.example.com/urun",
    check_status: null,
    checked_at: null,
  },
];

function form(values: Record<string, string>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => fd.set(k, v));
  return fd;
}

const valid = (values: Record<string, string> = {}) =>
  form({
    product_id: PRODUCT_ID,
    updated_at: V1,
    "link.live_demo.title": "Demo",
    "link.live_demo.url": "https://demo.example.com",
    "link.source_code.title": "Kod",
    "link.source_code.url": "https://git.example.com/urun",
    video_url: "https://youtu.be/dQw4w9WgXcQ",
    ...values,
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "user-session" });
  requireProductMember.mockResolvedValue(undefined);
  listLinkTypeOptions.mockResolvedValue({ ok: true, data: OPTIONS });
  listProductLinks.mockResolvedValue({ ok: true, data: SAVED_LINKS });
  checkLink.mockResolvedValue("ok");
  rpcResults = {
    save_product_links: { data: V2 },
    record_link_check: { data: CHECKED_AT },
  };
  rpcResultFor = null;
});

describe("saveProductLinks", () => {
  it("geçerli formu tek çağrıda kaydeder, yeni sürümü ve kayıtlı bağlantıları döner", async () => {
    const state = await saveProductLinks(valid());

    expect(requireUser).toHaveBeenCalledWith(`/products/${PRODUCT_ID}/links`);
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("save_product_links", {
      p_product_id: PRODUCT_ID,
      p_updated_at: V1,
      p_links: [
        { link_type: "live_demo", title: "Demo", url: "https://demo.example.com" },
        { link_type: "source_code", title: "Kod", url: "https://git.example.com/urun" },
      ],
      p_video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
    expect(state).toEqual({ success: true, updated_at: V2, links: SAVED_LINKS });
    // Kayıt kontrolü beklemez (B-15).
    expect(checkLink).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("boş form tüm bağlantıları ve videoyu siler", async () => {
    await saveProductLinks(form({ product_id: PRODUCT_ID, updated_at: V1 }));
    expect(rpc).toHaveBeenCalledWith(
      "save_product_links",
      expect.objectContaining({ p_links: [], p_video_url: null }),
    );
  });

  it.each([
    ["geçersiz id", { product_id: "abc" }],
    ["boş sürüm", { updated_at: "" }],
    ["geçersiz sürüm", { updated_at: "dün" }],
  ])("%s → kayıt yok, yetki çağrılmaz", async (_name, values) => {
    const state = await saveProductLinks(valid(values));
    expect(state.error).toMatch(/Form bilgisi geçersiz/);
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("doğrulama hatası alanlara döner, kayıt yapılmaz (AC-1.2.2-02)", async () => {
    const state = await saveProductLinks(
      valid({
        "link.live_demo.url": "http://demo.example.com",
        video_url: "https://www.dailymotion.com/video/x7tgad0",
      }),
    );
    expect(state.fieldErrors).toEqual({
      "link.live_demo.url": "Adres https:// ile başlamalıdır.",
      video_url: expect.stringMatching(/YouTube, Loom ya da Vimeo/),
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("yetki hatası fırlatılırsa kayıt yapılmaz", async () => {
    requireProductMember.mockRejectedValue(new Error("Bu ürünün ekibinde değilsiniz."));
    await expect(saveProductLinks(valid())).rejects.toThrow("ekibinde değilsiniz");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("koşul tutmazsa (null) çakışma mesajı", async () => {
    rpcResults.save_product_links = { data: null };
    const state = await saveProductLinks(valid());
    expect(state.error).toMatch(/başka bir yerde daha yeni kaydedilmiş/);
    expect(state.success).toBeUndefined();
  });

  it("veritabanı hatasında genel mesaj, tekrar denenebilir (AC-1.2.2-06)", async () => {
    rpcResults.save_product_links = { error: { code: "XX000", message: "iç hata" } };
    const state = await saveProductLinks(valid());
    expect(state).toEqual({ error: "Bağlantılar şu an kaydedilemedi. Lütfen tekrar deneyin." });
  });

  it("seçenekler okunamazsa kayıt yapılmaz", async () => {
    listLinkTypeOptions.mockResolvedValue({ ok: false, error: "Bağlantı türleri yüklenemiyor." });
    const state = await saveProductLinks(valid());
    expect(state.error).toBe("Bağlantı türleri yüklenemiyor.");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("checkProductLinks (AC-1.2.2-03 · B-15)", () => {
  it("yalnızca demo ve mağaza bağlantılarını kontrol eder, sonucu yazar ve döner", async () => {
    checkLink.mockResolvedValue("failed");
    const result = await checkProductLinks(PRODUCT_ID);

    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(checkLink).toHaveBeenCalledTimes(1);
    expect(checkLink).toHaveBeenCalledWith("live_demo", "https://demo.example.com");
    expect(rpc).toHaveBeenCalledWith("record_link_check", {
      p_product_id: PRODUCT_ID,
      p_link_type: "live_demo",
      p_url: "https://demo.example.com",
      p_status: "failed",
    });
    expect(result).toEqual({
      ok: true,
      data: [{ link_type: "live_demo", check_status: "failed", checked_at: CHECKED_AT }],
    });
  });

  it("adres kontrol sırasında değiştiyse (null) sonuç dönmez", async () => {
    listProductLinks.mockResolvedValue({
      ok: true,
      data: [
        { ...SAVED_LINKS[0] },
        {
          link_type: "play_store",
          title: "Play",
          url: "https://play.google.com/store/apps/details?id=x",
          check_status: null,
          checked_at: null,
        },
      ],
    });
    rpcResultFor = (_name, args) =>
      args.p_link_type === "play_store"
        ? { data: null, error: null }
        : { data: CHECKED_AT, error: null };

    const result = await checkProductLinks(PRODUCT_ID);
    expect(result).toEqual({
      ok: true,
      data: [{ link_type: "live_demo", check_status: "ok", checked_at: CHECKED_AT }],
    });
  });

  it("sonuç yazılamazsa hata döner", async () => {
    rpcResults.record_link_check = { error: { code: "XX000", message: "iç hata" } };
    const result = await checkProductLinks(PRODUCT_ID);
    expect(result).toEqual({
      ok: false,
      error: "Bağlantı kontrolü şu an kaydedilemedi. Lütfen tekrar deneyin.",
    });
  });

  it("geçersiz ürün kimliğinde kontrol yapılmaz", async () => {
    const result = await checkProductLinks("../etc");
    expect(result.ok).toBe(false);
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(checkLink).not.toHaveBeenCalled();
  });

  it("kontrol edilecek bağlantı yoksa istek atılmaz", async () => {
    listProductLinks.mockResolvedValue({ ok: true, data: [SAVED_LINKS[1]] });
    await expect(checkProductLinks(PRODUCT_ID)).resolves.toEqual({ ok: true, data: [] });
    expect(checkLink).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("yayındaki ürün · bağlantı revizyonu (T-009 · AC-1.2.2-06)", () => {
  const REVISION_ID = "00000000-0000-4000-8000-000000000002";
  const R1 = "2026-12-06T10:00:00.000000+00:00";
  const R2 = "2026-12-06T10:05:00.000000+00:00";
  const demo = { link_type: "live_demo", title: "Demo", url: "https://demo.example.com" };
  const code = { link_type: "source_code", title: "Kod", url: "https://git.example.com/urun" };
  // Kayıtlı video kanonik biçimdedir (parseVideoUrl); formdaki kısa adres aynı videodur.
  const VIDEO = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

  const published = (status = "published") => ({
    ok: true,
    data: {
      kind: "found",
      product: {
        id: PRODUCT_ID,
        status,
        updated_at: V1,
        slug: "urun",
        maturity: "beta",
        values: {
          name: "Ürün",
          video_url: VIDEO,
          technologies: [],
          images: [],
          links: [demo, code],
        },
      },
    },
  });
  const draft = (changes: Record<string, unknown>, status = "draft") => ({
    ok: true,
    data: {
      id: REVISION_ID,
      product_id: PRODUCT_ID,
      status,
      changes,
      changed_fields: Object.keys(changes),
      submitted_at: null,
      updated_at: R1,
    },
  });
  const revisionForm = (values: Record<string, string> = {}) => {
    const fd = valid({
      "link.play_store.title": "Play",
      "link.play_store.url": "https://play.google.com/store/apps/details?id=x",
      ...values,
    });
    fd.delete("updated_at");
    fd.set("revision_updated_at", values.revision_updated_at ?? "");
    return fd;
  };

  beforeEach(() => {
    getPublishedRevisionValues.mockResolvedValue(published());
    getOpenRevision.mockResolvedValue({ ok: true, data: null });
    saveProductRevision.mockResolvedValue({ ok: true, data: { id: REVISION_ID, updated_at: R2 } });
  });

  describe("saveProductLinksRevision", () => {
    it("canlı tabloya değil taslak revizyona önerilen tam listeyi yazar", async () => {
      const state = await saveProductLinksRevision(revisionForm());
      expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
      expect(rpc).not.toHaveBeenCalled(); // save_product_links çağrılmaz
      expect(saveProductRevision).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        PRODUCT_ID,
        null,
        {
          links: [
            demo,
            {
              link_type: "play_store",
              title: "Play",
              url: "https://play.google.com/store/apps/details?id=x",
            },
            code,
          ],
        },
      );
      expect(state).toMatchObject({ success: true, revision_updated_at: R2, hasChanges: true });
      // Aynı adresli demo bağlantısının yayındaki kontrol sonucu gösterilir; yeni bağlantıda yok.
      expect(state.links?.map((l) => [l.link_type, l.check_status])).toEqual([
        ["live_demo", null],
        ["play_store", null],
        ["source_code", null],
      ]);
    });

    it("açık taslağın diğer anahtarlarını korur, sürümüne koşulludur", async () => {
      getOpenRevision.mockResolvedValue(draft({ name: "Yeni Ad" }));
      await saveProductLinksRevision(revisionForm({ revision_updated_at: R1, video_url: "" }));
      expect(saveProductRevision).toHaveBeenCalledWith(expect.anything(), PRODUCT_ID, R1, {
        name: "Yeni Ad",
        video_url: null,
        links: expect.any(Array),
      });
    });

    it("açık revizyon yokken değişiklik yoksa revizyon açmaz", async () => {
      const fd = valid();
      fd.delete("updated_at");
      fd.set("revision_updated_at", "");
      const state = await saveProductLinksRevision(fd);
      expect(state.error).toMatch(/kaydedilecek değişiklik yok/);
      expect(saveProductRevision).not.toHaveBeenCalled();
    });

    it.each([
      [
        "güncelleme incelemede",
        () => getOpenRevision.mockResolvedValue(draft({}, "pending")),
        /incelemede/,
      ],
      ["sürüm eski", () => getOpenRevision.mockResolvedValue(draft({})), /daha yeni kaydedilmiş/],
      [
        "ürün yayında değil",
        () => getPublishedRevisionValues.mockResolvedValue(published("draft")),
        /yayında değil/,
      ],
    ])("%s → kaydedilmez", async (_label, arrange, message) => {
      arrange();
      const state = await saveProductLinksRevision(revisionForm());
      expect(state.error).toMatch(message);
      expect(saveProductRevision).not.toHaveBeenCalled();
    });

    it("doğrulama hatası alanlara döner", async () => {
      const state = await saveProductLinksRevision(
        revisionForm({ "link.live_demo.url": "http://demo.example.com" }),
      );
      expect(state.fieldErrors).toBeDefined();
      expect(saveProductRevision).not.toHaveBeenCalled();
    });

    it("çakışma (boş sonuç ya da 23505) ve geçersiz liste (22023) anlaşılır mesaj", async () => {
      saveProductRevision.mockResolvedValueOnce({ ok: false, kind: "conflict" });
      expect((await saveProductLinksRevision(revisionForm())).error).toMatch(
        /daha yeni kaydedilmiş/,
      );
      saveProductRevision.mockResolvedValueOnce({
        ok: false,
        kind: "rpc",
        error: { code: "23505", message: "x" },
      });
      expect((await saveProductLinksRevision(revisionForm())).error).toMatch(
        /daha yeni kaydedilmiş/,
      );
      saveProductRevision.mockResolvedValueOnce({
        ok: false,
        kind: "rpc",
        error: { code: "22023", message: "x" },
      });
      expect((await saveProductLinksRevision(revisionForm())).error).toMatch(/kurallara uymuyor/);
    });

    it("geçersiz sürüm metninde yetki ve kayıt yapılmaz", async () => {
      const state = await saveProductLinksRevision(revisionForm({ revision_updated_at: "dün" }));
      expect(state.error).toBeDefined();
      expect(requireProductMember).not.toHaveBeenCalled();
    });
  });

  describe("checkRevisionLinks", () => {
    it("taslaktaki önerilen demo/mağaza bağlantılarını kontrol eder, sonucu yazmaz", async () => {
      getOpenRevision.mockResolvedValue(
        draft({
          links: [
            { link_type: "app_store", title: "App", url: "https://apps.apple.com/app/id1" },
            code,
          ],
        }),
      );
      checkLink.mockResolvedValue("failed");
      const result = await checkRevisionLinks(PRODUCT_ID);
      expect(checkLink).toHaveBeenCalledExactlyOnceWith(
        "app_store",
        "https://apps.apple.com/app/id1",
      );
      expect(rpc).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        ok: true,
        data: [{ link_type: "app_store", check_status: "failed" }],
      });
    });

    it("öneri yoksa yayındaki bağlantılar kontrol edilir", async () => {
      await checkRevisionLinks(PRODUCT_ID);
      expect(checkLink).toHaveBeenCalledExactlyOnceWith("live_demo", "https://demo.example.com");
    });
  });
});
