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

const { checkProductLinks, saveProductLinks } = await import("./links-actions");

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
      valid({ "link.live_demo.url": "http://demo.example.com", video_url: "https://vimeo.com/1" }),
    );
    expect(state.fieldErrors).toEqual({
      "link.live_demo.url": "Adres https:// ile başlamalıdır.",
      video_url: expect.stringMatching(/YouTube ya da Loom/),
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
