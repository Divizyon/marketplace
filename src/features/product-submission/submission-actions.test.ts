import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri ve bağımlılıklar taklit edilir; veritabanına ve ağa gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));

const requireProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProductMember: (id: string) => requireProductMember(id),
}));

const getSubmissionCandidate = vi.fn();
vi.mock("./submission-queries", () => ({
  getSubmissionCandidate: (id: string) => getSubmissionCandidate(id),
}));

const checkLink = vi.fn();
vi.mock("./link-check", () => ({
  checkLink: (type: string, url: string) => checkLink(type, url),
}));

const recordLinkCheck = vi.fn();
vi.mock("./links-rpc", () => ({
  recordLinkCheck: (_client: unknown, args: unknown) => recordLinkCheck(args),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

const { submitProduct } = await import("./submission-actions");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const V1 = "2026-12-07T10:00:00.000000+00:00";

const COMPLETE_PRODUCT = {
  status: "draft",
  updated_at: V1,
  fields: {
    name: "Örnek Ürün",
    summary: "Sentetik test ürünü için yeterince uzun özet.",
    description: "a".repeat(300),
    category: "education",
    platform: "web",
    source: "sprint_case",
    slug: "ornek-urun",
    partner_id: null,
  },
  links: [
    {
      link_type: "live_demo",
      title: "Demo",
      url: "https://demo.example.com",
      check_status: "ok",
      checked_at: V1,
    },
    {
      link_type: "source_code",
      title: "Kod",
      url: "https://git.example.com/urun",
      check_status: null,
      checked_at: null,
    },
  ],
  images: [{ kind: "cover" }, { kind: "gallery" }, { kind: "gallery" }],
  team: { memberCount: 2, missingRoleCount: 0 },
};

function form(values: Record<string, string>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => fd.set(k, v));
  return fd;
}

const submit = (values: Record<string, string> = { product_id: PRODUCT_ID, updated_at: V1 }) =>
  submitProduct({}, form(values));

beforeEach(() => {
  vi.clearAllMocks();
  getSubmissionCandidate.mockResolvedValue({
    ok: true,
    data: { kind: "found", product: structuredClone(COMPLETE_PRODUCT) },
  });
  checkLink.mockResolvedValue("ok");
  recordLinkCheck.mockResolvedValue({ ok: true, checked_at: V1 });
});

describe("submitProduct · giriş ve yetki", () => {
  it("geçersiz gizli alanlarda hiçbir şey okunmaz", async () => {
    const state = await submit({ product_id: "x", updated_at: V1 });
    expect(state.error).toMatch(/Form bilgisi geçersiz/);
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(getSubmissionCandidate).not.toHaveBeenCalled();
  });

  it("önce oturum, sonra ürün ekibi üyeliği denetlenir", async () => {
    await submit();
    expect(requireUser).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
  });

  it("üye değilse durur, veri okunmaz", async () => {
    requireProductMember.mockRejectedValueOnce(new Error("NEXT_HTTP_ERROR_FALLBACK;403"));
    await expect(submit()).rejects.toThrow();
    expect(getSubmissionCandidate).not.toHaveBeenCalled();
  });
});

describe("submitProduct · durum ve sürüm", () => {
  it("taslak olmayan ürün gönderilmez, bağlantı kontrol edilmez", async () => {
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: { kind: "found", product: { ...COMPLETE_PRODUCT, status: "pending_review" } },
    });
    const state = await submit();
    expect(state.error).toMatch(/artık taslak değil/);
    expect(checkLink).not.toHaveBeenCalled();
  });

  it("formdaki sürüm kayıtlı sürümden farklıysa gönderilmez", async () => {
    const state = await submit({ product_id: PRODUCT_ID, updated_at: "2026-12-07T09:00:00Z" });
    expect(state.error).toMatch(/daha yeni kaydedilmiş/);
    expect(checkLink).not.toHaveBeenCalled();
  });

  it("aynı anın farklı yazımı aynı sürüm sayılır", async () => {
    const state = await submit({ product_id: PRODUCT_ID, updated_at: "2026-12-07T10:00:00Z" });
    expect(state.error).not.toMatch(/daha yeni kaydedilmiş/);
  });

  it("bulunamayan ürün", async () => {
    getSubmissionCandidate.mockResolvedValueOnce({ ok: true, data: { kind: "not_found" } });
    expect((await submit()).error).toBe("Ürün bulunamadı.");
  });
});

describe("submitProduct · bağlantının yeniden kontrolü (B-15)", () => {
  it("yalnızca demo ve mağaza bağlantıları veritabanındaki adresle kontrol edilir ve kaydedilir", async () => {
    await submit();
    expect(checkLink).toHaveBeenCalledTimes(1);
    expect(checkLink).toHaveBeenCalledWith("live_demo", "https://demo.example.com");
    expect(recordLinkCheck).toHaveBeenCalledWith({
      p_product_id: PRODUCT_ID,
      p_link_type: "live_demo",
      p_url: "https://demo.example.com",
      p_status: "ok",
    });
  });

  it("kayıtlı sonuç 'ok' olsa da yeni kontrol başarısızsa gönderilmez", async () => {
    checkLink.mockResolvedValueOnce("failed");
    const state = await submit();
    expect(state.error).toMatch(/eksik ya da hatalı/);
    expect(state.failed?.map((f) => f.id)).toEqual(["links"]);
  });

  it("sonuç kaydedilemese de karar yeni kontrolle verilir", async () => {
    recordLinkCheck.mockResolvedValueOnce({ ok: false, kind: "rpc", error: { message: "x" } });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const state = await submit();
    expect(state.failed).toBeUndefined();
    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });
});

describe("submitProduct · kayıtlı veriyle kontrol listesi (AC-1.5.2-02)", () => {
  it("eksik alan ve görseller maddeler ve alan hatalarıyla döner", async () => {
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: {
        kind: "found",
        product: {
          ...COMPLETE_PRODUCT,
          fields: { ...COMPLETE_PRODUCT.fields, summary: null, slug: "Ab" },
          images: [{ kind: "gallery" }],
        },
      },
    });
    const state = await submit();
    expect(state.success).toBeUndefined();
    expect(state.fieldErrors).toEqual({
      summary: "Özet zorunludur.",
      slug: "Sayfa adresi en az 3 karakter olmalı.",
    });
    expect(state.failed?.map((f) => f.id)).toEqual(["summary", "slug", "cover", "gallery"]);
  });

  it("partner projesinde partner ve eksik üye rolü engeller (PO, 7 Ara)", async () => {
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: {
        kind: "found",
        product: {
          ...COMPLETE_PRODUCT,
          fields: { ...COMPLETE_PRODUCT.fields, source: "partner_project" },
          team: { memberCount: 2, missingRoleCount: 1 },
        },
      },
    });
    const state = await submit();
    expect(state.fieldErrors).toEqual({
      partner_id: "Kaynak “Partner projesi” seçildiğinde partner zorunludur.",
    });
    expect(state.failed?.map((f) => f.id)).toEqual(["partner_id", "members"]);
  });

  it("kontroller tamamsa geçiş henüz yapılmaz, açık bir mesaj döner", async () => {
    const state = await submit();
    expect(state.success).toBeUndefined();
    expect(state.failed).toBeUndefined();
    expect(state.error).toMatch(/henüz etkin değil/);
  });
});
