import { createHmac } from "node:crypto";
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
vi.mock("@/shared/link-check/link-check", () => ({
  checkLink: (type: string, url: string) => checkLink(type, url),
}));

const recordLinkCheck = vi.fn();
vi.mock("./links-rpc", () => ({
  recordLinkCheck: (_client: unknown, args: unknown) => recordLinkCheck(args),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

// redirect, Next.js'teki gibi fırlatır; hedef adres hata mesajından okunur.
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT;${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }));
const afterTasks: (() => Promise<void>)[] = [];
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => afterTasks.push(task),
}));

// Sentetik, gerçek olmayan anahtar (en az 32 bayt kuralını karşılar).
const PROOF_KEY = "k".repeat(32);
const serverEnv = vi.fn();
vi.mock("@/lib/env", () => ({ optionalServerEnv: () => serverEnv() }));

const callSubmitProduct = vi.fn();
const callWithdrawProductSubmission = vi.fn();
vi.mock("./submission-rpc", () => ({
  callSubmitProduct: (_c: unknown, args: unknown, proof: string) => callSubmitProduct(args, proof),
  callWithdrawProductSubmission: (_c: unknown, ...rest: unknown[]) =>
    callWithdrawProductSubmission(...rest),
}));

const notify_review_submission = vi.fn();
vi.mock("./submission-notify", () => ({
  notify_review_submission: (...a: unknown[]) => notify_review_submission(...a),
}));

const { submitProduct, withdrawSubmission } = await import("./submission-actions");
const { submissionProofMessage } = await import("./submission-proof");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const USER_ID = "00000000-0000-4000-8000-0000000000aa";
const V1 = "2026-12-07T10:00:00.123456+00:00";
const V2 = "2026-12-07T10:05:00.654321+00:00";

const COMPLETE_PRODUCT = {
  status: "draft",
  updated_at: V1,
  fields: {
    name: "Örnek Ürün",
    summary: "Sentetik test ürünü için yeterince uzun özet.",
    description: "a".repeat(300),
    category: "education",
    platforms: "web",
    source: "sprint_case",
    slug: "ornek-urun",
    partner_id: null,
    sprint_id: "3",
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

const withdraw = (values: Record<string, string> = { product_id: PRODUCT_ID, updated_at: V1 }) =>
  withdrawSubmission({}, form(values));

/** Yönlendirme hedefini döndürür; yönlendirme olmazsa hata verir. */
async function redirectedTo(run: Promise<unknown>): Promise<string> {
  const error = await run.then(
    () => null,
    (e: unknown) => e,
  );
  const match = error instanceof Error ? /^NEXT_REDIRECT;(.*)$/.exec(error.message) : null;
  if (!match) throw new Error("yönlendirme bekleniyordu");
  return match[1];
}

const noticePath = (notice: string) => `/products/${PRODUCT_ID}?notice=${notice}`;

beforeEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  afterTasks.length = 0;
  requireUser.mockResolvedValue({ id: USER_ID });
  serverEnv.mockReturnValue({ MARKETPLACE_SUBMISSION_PROOF_KEY: PROOF_KEY });
  getSubmissionCandidate.mockResolvedValue({
    ok: true,
    data: { kind: "found", product: structuredClone(COMPLETE_PRODUCT) },
  });
  checkLink.mockResolvedValue("ok");
  recordLinkCheck.mockResolvedValue({ ok: true, checked_at: V1 });
  callSubmitProduct.mockResolvedValue({ ok: true, updated_at: V2 });
  callWithdrawProductSubmission.mockResolvedValue({ ok: true, updated_at: V2 });
});

describe("submitProduct · giriş ve yetki", () => {
  it("geçersiz gizli alanlarda hiçbir şey okunmaz", async () => {
    const state = await submit({ product_id: "x", updated_at: V1 });
    expect(state.error).toMatch(/Form bilgisi geçersiz/);
    expect(requireProductMember).not.toHaveBeenCalled();
    expect(getSubmissionCandidate).not.toHaveBeenCalled();
  });

  it("önce oturum, sonra ürün ekibi üyeliği denetlenir", async () => {
    await redirectedTo(submit());
    expect(requireUser).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
  });

  it("üye değilse durur, veri okunmaz", async () => {
    requireProductMember.mockRejectedValueOnce(new Error("NEXT_HTTP_ERROR_FALLBACK;403"));
    await expect(submit()).rejects.toThrow();
    expect(getSubmissionCandidate).not.toHaveBeenCalled();
  });
});

describe("submitProduct · imza anahtarı (Tech Lead, 7 Ara)", () => {
  it.each([undefined, "kisa-anahtar"])(
    "anahtar yoksa ya da 32 bayttan kısaysa RPC çağrılmaz (%s)",
    async (key) => {
      serverEnv.mockReturnValue({ MARKETPLACE_SUBMISSION_PROOF_KEY: key });
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const state = await submit();
      expect(state.error).toBe("İncelemeye gönderim şu anda kullanılamıyor.");
      expect(checkLink).not.toHaveBeenCalled();
      expect(callSubmitProduct).not.toHaveBeenCalled();
      if (key) expect(JSON.stringify(warn.mock.calls)).not.toContain(key);
    },
  );
});

describe("submitProduct · durum ve sürüm", () => {
  it("taslak olmayan ürün gönderilmez; güncel durum tekrar deneme mesajıyla açılır", async () => {
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: { kind: "found", product: { ...COMPLETE_PRODUCT, status: "pending_review" } },
    });
    expect(await redirectedTo(submit())).toBe(noticePath("submit_stale"));
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(checkLink).not.toHaveBeenCalled();
  });

  it("sürüm DB metniyle birebir karşılaştırılır: aynı milisaniyedeki başka sürüm de farklıdır", async () => {
    const sameMs = "2026-12-07T10:00:00.123999+00:00";
    expect(await redirectedTo(submit({ product_id: PRODUCT_ID, updated_at: sameMs }))).toBe(
      noticePath("submit_stale"),
    );
    expect(checkLink).not.toHaveBeenCalled();
    expect(callSubmitProduct).not.toHaveBeenCalled();
  });

  it("Yayından Kaldırıldı ürün aynı akışla gönderilir: yeniden kontrol, kanıt, RPC, bildirim (T-025)", async () => {
    serverEnv.mockReturnValue({ MARKETPLACE_SUBMISSION_PROOF_KEY: PROOF_KEY });
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: { kind: "found", product: { ...COMPLETE_PRODUCT, status: "unpublished" } },
    });
    expect(await redirectedTo(submit())).toBe(noticePath("submitted"));
    expect(checkLink).toHaveBeenCalled();
    const [args, proof] = callSubmitProduct.mock.calls[0];
    expect(args).toEqual({ p_product_id: PRODUCT_ID, p_updated_at: V1 });
    expect(JSON.parse(proof)).toMatchObject({ version: V1, linkType: "live_demo" });
    await afterTasks[0]();
    expect(notify_review_submission).toHaveBeenCalledTimes(1);
  });

  it("Yayından Kaldırıldı üründe eksik alan gönderimi engeller, RPC çağrılmaz (T-025)", async () => {
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: {
        kind: "found",
        product: {
          ...COMPLETE_PRODUCT,
          status: "unpublished",
          fields: { ...COMPLETE_PRODUCT.fields, summary: null },
        },
      },
    });
    const state = await submit();
    expect(state.error).toMatch(/eksik ya da hatalı/);
    expect(state.fieldErrors).toHaveProperty("summary");
    expect(callSubmitProduct).not.toHaveBeenCalled();
    expect(afterTasks).toHaveLength(0);
  });

  it.each(["published", "archived"] as const)("%s ürün gönderilmez (T-025)", async (status) => {
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: { kind: "found", product: { ...COMPLETE_PRODUCT, status } },
    });
    expect(await redirectedTo(submit())).toBe(noticePath("submit_stale"));
    expect(callSubmitProduct).not.toHaveBeenCalled();
  });

  it("bulunamayan ürün", async () => {
    getSubmissionCandidate.mockResolvedValueOnce({ ok: true, data: { kind: "not_found" } });
    expect((await submit()).error).toBe("Ürün bulunamadı.");
  });
});

describe("submitProduct · bağlantının yeniden kontrolü (B-15)", () => {
  it("yalnızca demo ve mağaza bağlantıları veritabanındaki adresle kontrol edilir ve kaydedilir", async () => {
    await redirectedTo(submit());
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
    expect(callSubmitProduct).not.toHaveBeenCalled();
    // Ekrandaki liste güncel sonuçla yenilenir (Tech Lead bulgusu, 8 Ara).
    expect(state.links).toEqual([
      { link_type: "live_demo", check_status: "failed" },
      { link_type: "source_code", check_status: null },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
  });

  it("sonuç kaydedilemese de karar yeni kontrolle verilir", async () => {
    recordLinkCheck.mockResolvedValueOnce({ ok: false, kind: "rpc", error: { message: "x" } });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await redirectedTo(submit())).toBe(noticePath("submitted"));
    expect(errorLog).toHaveBeenCalled();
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
    expect(state.fieldErrors).toEqual({
      summary: "Özet zorunludur.",
      slug: "Sayfa adresi en az 3 karakter olmalı.",
    });
    expect(state.failed?.map((f) => f.id)).toEqual(["summary", "slug", "cover", "gallery"]);
    expect(callSubmitProduct).not.toHaveBeenCalled();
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

  it("Sprint case'te kayıtlı sprint yoksa gönderilmez (T-013 · AC-1.5.1-01)", async () => {
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: {
        kind: "found",
        product: { ...COMPLETE_PRODUCT, fields: { ...COMPLETE_PRODUCT.fields, sprint_id: null } },
      },
    });
    const state = await submit();
    expect(state.fieldErrors).toEqual({
      sprint_id: "Kaynak “Sprint case” seçildiğinde sprint zorunludur.",
    });
    expect(state.failed?.map((f) => f.id)).toEqual(["sprint_id"]);
    expect(callSubmitProduct).not.toHaveBeenCalled();
  });
});

describe("submitProduct · submit_product (divizyon-veri #125)", () => {
  it("DB sürümü aynen iletilir; kanıt doğrulanan bağlantıyla imzalanır", async () => {
    const now = 1_796_700_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);
    expect(await redirectedTo(submit())).toBe(noticePath("submitted"));
    const [args, proof] = callSubmitProduct.mock.calls[0];
    expect(args).toEqual({ p_product_id: PRODUCT_ID, p_updated_at: V1 });

    const parsed = JSON.parse(proof);
    const expiresAt = Math.floor(now / 1000) + 30;
    expect(parsed).toMatchObject({ version: V1, linkType: "live_demo", expiresAt });
    const message = submissionProofMessage(
      {
        userId: USER_ID,
        productId: PRODUCT_ID,
        version: V1,
        linkType: "live_demo",
        url: "https://demo.example.com",
      },
      expiresAt,
    );
    expect(parsed.signature).toBe(createHmac("sha256", PROOF_KEY).update(message).digest("hex"));
  });

  it("başarıda bildirim yanıttan sonra gönderilir ve sayfa 'gönderildi' mesajıyla açılır", async () => {
    serverEnv.mockReturnValue({ MARKETPLACE_SUBMISSION_PROOF_KEY: PROOF_KEY });
    expect(await redirectedTo(submit())).toBe(noticePath("submitted"));
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(notify_review_submission).not.toHaveBeenCalled();
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]();
    expect(notify_review_submission).toHaveBeenCalledWith({
      product_id: PRODUCT_ID,
      product_name: "Örnek Ürün",
    });
  });

  it("null dönerse bildirim yok; güncel durum tekrar deneme mesajıyla açılır", async () => {
    callSubmitProduct.mockResolvedValueOnce({ ok: false, kind: "conflict" });
    expect(await redirectedTo(submit())).toBe(noticePath("submit_stale"));
    expect(afterTasks).toHaveLength(0);
  });

  it("23514, oturum ve diğer hatalarda mesaj döner, bildirim gönderilmez, anahtar loglanmaz", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    callSubmitProduct.mockResolvedValueOnce({
      ok: false,
      kind: "rejected",
      error: { message: "güncel sunucu bağlantı doğrulaması gerekli" },
    });
    expect((await submit()).error).toMatch(/veritabanı kontrolünden geçmedi/);
    callSubmitProduct.mockResolvedValueOnce({ ok: false, kind: "unauthenticated" });
    expect((await submit()).error).toMatch(/Oturumunuz sona ermiş/);
    callSubmitProduct.mockResolvedValueOnce({ ok: false, kind: "rpc", error: { message: "x" } });
    expect((await submit()).error).toMatch(/şu an gönderilemedi/);
    expect(afterTasks).toHaveLength(0);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(PROOF_KEY);
  });
});

describe("withdrawSubmission (AC-1.5.2-05, 06)", () => {
  it("anahtar gerekmez; üyelik denetlenir, sürüm aynen ve başlıksız iletilir", async () => {
    serverEnv.mockReturnValue({});
    expect(await redirectedTo(withdraw())).toBe(noticePath("withdrawn"));
    expect(requireProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(callWithdrawProductSubmission.mock.calls[0]).toEqual([
      { p_product_id: PRODUCT_ID, p_updated_at: V1 },
    ]);
    expect(afterTasks).toHaveLength(0);
  });

  it("null dönerse 'bu arada sonuçlandı' mesajıyla güncel durum açılır", async () => {
    callWithdrawProductSubmission.mockResolvedValueOnce({ ok: false, kind: "conflict" });
    expect(await redirectedTo(withdraw())).toBe(noticePath("withdraw_stale"));
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
  });

  it("geçersiz form ve RPC hatası mesaj döner", async () => {
    expect((await withdraw({ product_id: "x", updated_at: V1 })).error).toMatch(/geçersiz/);
    vi.spyOn(console, "error").mockImplementation(() => {});
    callWithdrawProductSubmission.mockResolvedValueOnce({
      ok: false,
      kind: "rpc",
      error: { message: "x" },
    });
    expect((await withdraw()).error).toMatch(/geri çekilemedi/);
  });
});

describe("submitProduct · birime göre video kanıtı (T-157, divizyon-veri #308)", () => {
  const VIDEO = "https://vimeo.com/123456";
  const DEMO = COMPLETE_PRODUCT.links[0];
  const candidate = (patch: Record<string, unknown>) =>
    getSubmissionCandidate.mockResolvedValueOnce({
      ok: true,
      data: {
        kind: "found",
        product: {
          ...structuredClone(COMPLETE_PRODUCT),
          fields: { ...COMPLETE_PRODUCT.fields, platforms: null },
          links: [],
          video_url: VIDEO,
          ...patch,
        },
      },
    });

  it.each(["yeni_medya", "animasyon"])(
    "%s: demo/mağaza bağlantısı yoksa video kontrol edilir, `video` türüyle imzalanır; platform gerekmez",
    async (unit) => {
      const now = 1_796_700_000_000;
      vi.spyOn(Date, "now").mockReturnValue(now);
      candidate({ unit });
      expect(await redirectedTo(submit())).toBe(noticePath("submitted"));
      expect(checkLink).toHaveBeenCalledWith("live_demo", VIDEO);
      const parsed = JSON.parse(callSubmitProduct.mock.calls[0][1]);
      const expiresAt = Math.floor(now / 1000) + 30;
      expect(parsed).toMatchObject({ version: V1, linkType: "video", expiresAt });
      const message = submissionProofMessage(
        { userId: USER_ID, productId: PRODUCT_ID, version: V1, linkType: "video", url: VIDEO },
        expiresAt,
      );
      expect(parsed.signature).toBe(createHmac("sha256", PROOF_KEY).update(message).digest("hex"));
    },
  );

  it("Yazılım'da video kanıtı gönderilmez; bağlantı ve platform eksik döner", async () => {
    candidate({ unit: "yazilim" });
    const state = await submit();
    expect(callSubmitProduct).not.toHaveBeenCalled();
    expect(checkLink).not.toHaveBeenCalled();
    expect(state.failed?.map((item) => item.id)).toEqual(["platforms", "links"]);
  });

  it("birimsiz kategori Yazılım sayılır", async () => {
    candidate({ unit: null });
    await submit();
    expect(callSubmitProduct).not.toHaveBeenCalled();
  });

  it("çalışan demo bağlantısı varsa bugünkü kanıt gönderilir, video kontrol edilmez", async () => {
    candidate({ unit: "animasyon", links: [structuredClone(DEMO)] });
    expect(await redirectedTo(submit())).toBe(noticePath("submitted"));
    expect(checkLink.mock.calls).toEqual([["live_demo", DEMO.url]]);
    expect(JSON.parse(callSubmitProduct.mock.calls[0][1]).linkType).toBe("live_demo");
  });

  it("demo bağlantısı varsa çalışmasa da video yerine geçmez (DB product_video_only_link)", async () => {
    candidate({ unit: "yeni_medya", links: [structuredClone(DEMO)] });
    checkLink.mockResolvedValue("failed");
    const state = await submit();
    expect(checkLink.mock.calls).toEqual([["live_demo", DEMO.url]]);
    expect(callSubmitProduct).not.toHaveBeenCalled();
    expect(state.failed?.map((item) => item.id)).toEqual(["links"]);
  });

  it("videoya ulaşılamazsa gönderilmez; bağlantı maddesi hatalı döner", async () => {
    candidate({ unit: "animasyon" });
    checkLink.mockResolvedValue("failed");
    const state = await submit();
    expect(callSubmitProduct).not.toHaveBeenCalled();
    expect(state.failed).toEqual([
      expect.objectContaining({
        id: "links",
        message: expect.stringMatching(/^Tanıtım videosuna ulaşılamadı/),
      }),
    ]);
  });

  it("geçersiz biçimdeki video kontrol edilmez, sayılmaz", async () => {
    candidate({ unit: "animasyon", video_url: "https://www.dailymotion.com/video/x7tgad0" });
    await submit();
    expect(checkLink).not.toHaveBeenCalled();
    expect(callSubmitProduct).not.toHaveBeenCalled();
  });
});
