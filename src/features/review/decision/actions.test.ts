import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri ve bağımlılıklar taklit edilir; veritabanına ve ağa gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const requireUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));
const requireProgramTeam = vi.fn();
const canDecideMarketplaceProducts = vi.fn();
const isProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam: () => requireProgramTeam(),
  canDecideMarketplaceProducts: () => canDecideMarketplaceProducts(),
  isProductMember: (id: string) => isProductMember(id),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

// Sentetik, gerçek olmayan anahtar (en az 32 bayt kuralını karşılar).
const PROOF_KEY = "k".repeat(32);
const serverEnv = vi.fn();
vi.mock("@/lib/env", () => ({ optionalServerEnv: () => serverEnv() }));

const checkLink = vi.fn();
vi.mock("@/shared/link-check/link-check", () => ({
  checkLink: (type: string, url: string) => checkLink(type, url),
}));

const get_publish_candidate = vi.fn();
const get_revision_candidate = vi.fn();
vi.mock("./queries", () => ({
  get_publish_candidate: (id: string) => get_publish_candidate(id),
  get_revision_candidate: (id: string) => get_revision_candidate(id),
}));

const call_publish_product = vi.fn();
const call_approve_product_revision = vi.fn();
const call_reject_product = vi.fn();
const call_reject_product_revision = vi.fn();
vi.mock("./rpc", () => ({
  call_publish_product: (_c: unknown, args: unknown, proof: string) =>
    call_publish_product(args, proof),
  call_approve_product_revision: (_c: unknown, args: unknown, proof: string) =>
    call_approve_product_revision(args, proof),
  call_reject_product: (_c: unknown, args: unknown) => call_reject_product(args),
  call_reject_product_revision: (_c: unknown, args: unknown) => call_reject_product_revision(args),
}));

const notify_decision = vi.fn();
vi.mock("./notify", () => ({ notify_decision: (e: unknown) => notify_decision(e) }));

const revalidatePath = vi.fn();
const revalidateTag = vi.fn();
const updateTag = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
  updateTag: (...a: unknown[]) => updateTag(...a),
}));
const afterTasks: (() => Promise<void>)[] = [];
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => afterTasks.push(task) }));

const { approve_product_revision, publish_product, reject_product, reject_product_revision } =
  await import("./actions");
const { approval_proof_message } = await import("./proof");

const USER_ID = "00000000-0000-4000-8000-0000000000aa";
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000021";
const V1 = "2026-12-08T10:00:00.123456+00:00";
const RV1 = "2026-12-08T11:00:00.654321+00:00";
const V2 = "2026-12-08T12:00:00.000001+00:00";
const REASON = "Ekran görüntüleri ürünle uyuşmuyor.";

const DEMO = { link_type: "live_demo", url: "https://demo.example.test/app" };
const STORE = { link_type: "app_store", url: "https://apps.apple.com/tr/app/ornek/id1" };
const DOCS = { link_type: "docs", url: "https://docs.example.test" };
const VIDEO_URL = "https://vimeo.com/123456";
/** Yazılım birimi, video yok: T-157 öncesi davranış. */
const NO_VIDEO = { unit: "yazilim", video_url: null };

const NOT_PUBLISHABLE =
  "Ürün yayın koşullarını karşılamıyor ya da bağlantı doğrulaması geçersiz. Sayfayı yenileyip tekrar deneyin.";
const STALE = "Başvuru artık incelemeye açık değil. Sayfayı yenileyin.";

const rpcError = (code: string) => ({ code, message: `hata ${code}` });

beforeEach(() => {
  vi.clearAllMocks();
  afterTasks.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: USER_ID });
  requireProgramTeam.mockResolvedValue(undefined);
  canDecideMarketplaceProducts.mockResolvedValue(true);
  isProductMember.mockResolvedValue(false);
  serverEnv.mockReturnValue({ MARKETPLACE_APPROVAL_PROOF_KEY: PROOF_KEY });
  checkLink.mockResolvedValue("ok");
  get_publish_candidate.mockResolvedValue({
    ok: true,
    data: {
      kind: "found",
      status: "pending_review",
      updated_at: V1,
      name: "Test Ürünü",
      slug: "test-urunu",
      links: [DOCS, DEMO, STORE],
      video: NO_VIDEO,
    },
  });
  get_revision_candidate.mockResolvedValue({
    ok: true,
    data: {
      kind: "found",
      product_id: PRODUCT_ID,
      revision_status: "pending",
      revision_updated_at: RV1,
      product_status: "published",
      product_updated_at: V1,
      product_name: "Test Ürünü",
      product_slug: "test-urunu",
      links: [STORE],
      video: NO_VIDEO,
    },
  });
  call_publish_product.mockResolvedValue({ ok: true, updated_at: V2 });
  call_approve_product_revision.mockResolvedValue({ ok: true, updated_at: V2 });
  call_reject_product.mockResolvedValue({ ok: true, updated_at: V2 });
  call_reject_product_revision.mockResolvedValue({ ok: true, updated_at: V2 });
});

function expectValidProof(
  proof: string,
  input: Parameters<typeof approval_proof_message>[0],
): Record<string, unknown> {
  const header = JSON.parse(proof);
  const expected = createHmac("sha256", Buffer.from(PROOF_KEY, "utf8"))
    .update(approval_proof_message(input, header.expiresAt), "utf8")
    .digest("hex");
  expect(header.signature).toBe(expected);
  return header;
}

it("salt okuma yetkisiyle hiçbir yayın veya ret RPC'sini çağırmaz", async () => {
  canDecideMarketplaceProducts.mockResolvedValue(false);
  const expected = { error: "Bu ürün için yayın veya geri çevirme yetkiniz yok." };

  await expect(publish_product(PRODUCT_ID, V1, {}, true)).resolves.toEqual(expected);
  await expect(approve_product_revision(REVISION_ID, V1, {}, true)).resolves.toEqual(expected);
  await expect(reject_product(PRODUCT_ID, V1, {}, { reason: REASON })).resolves.toEqual(expected);
  await expect(reject_product_revision(REVISION_ID, V1, {}, { reason: REASON })).resolves.toEqual(
    expected,
  );

  expect(call_publish_product).not.toHaveBeenCalled();
  expect(call_approve_product_revision).not.toHaveBeenCalled();
  expect(call_reject_product).not.toHaveBeenCalled();
  expect(call_reject_product_revision).not.toHaveBeenCalled();
});

describe("publish_product", () => {
  it("bağlantıları yeniden kontrol eder, ilk geçen demo/mağaza bağlantısını imzalar ve yayımlar", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_796_731_200_000);
    const state = await publish_product(PRODUCT_ID, V1, {}, true);

    expect(state).toEqual({ success: true, updated_at: V2 });
    expect(requireProgramTeam).toHaveBeenCalled();
    // Yalnız kontrol edilen türler, DB'deki adreslerle; docs kontrol edilmez.
    expect(checkLink.mock.calls).toEqual([
      ["live_demo", DEMO.url],
      ["app_store", STORE.url],
    ]);
    const [args, proof] = call_publish_product.mock.calls[0];
    expect(args).toEqual({ p_product_id: PRODUCT_ID, p_updated_at: V1, p_partner_approved: true });
    const header = expectValidProof(proof, {
      operation: "publish_product",
      user_id: USER_ID,
      product_id: PRODUCT_ID,
      product_version: V1,
      link_type: "live_demo",
      url: DEMO.url,
    });
    expect(header).toMatchObject({
      productVersion: V1,
      revisionVersion: null,
      linkType: "live_demo",
      expiresAt: 1_796_731_230,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/(program)/review", "layout");
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:product:test-urunu");
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    now.mockRestore();
  });

  it("demo geçmezse sıradaki geçen bağlantı (mağaza) imzalanır", async () => {
    checkLink.mockImplementation(async (type: string) => (type === "live_demo" ? "failed" : "ok"));
    await publish_product(PRODUCT_ID, V1, {}, false);
    expect(JSON.parse(call_publish_product.mock.calls[0][1]).linkType).toBe("app_store");
  });

  it("hiçbir bağlantı B-15'ten geçmezse RPC çağrılmaz", async () => {
    checkLink.mockResolvedValue("failed");
    await expect(publish_product(PRODUCT_ID, V1, {}, true)).resolves.toEqual({
      error:
        "Canlı Demo, App Store ve Play Store bağlantılarından (Yeni Medya ve Animasyon'da tanıtım videosu dahil) hiçbiri şu an erişilebilir değil. Ürün yayımlanmadı.",
    });
    expect(call_publish_product).not.toHaveBeenCalled();
  });

  it("kontrol edilecek bağlantı yoksa RPC çağrılmaz", async () => {
    get_publish_candidate.mockResolvedValue({
      ok: true,
      data: {
        kind: "found",
        status: "pending_review",
        updated_at: V1,
        links: [DOCS],
        video: NO_VIDEO,
      },
    });
    await publish_product(PRODUCT_ID, V1, {}, true);
    expect(checkLink).not.toHaveBeenCalled();
    expect(call_publish_product).not.toHaveBeenCalled();
  });

  describe("video kanıtı (T-157)", () => {
    const withVideo = (unit: string | null, links = [DOCS]) =>
      get_publish_candidate.mockResolvedValue({
        ok: true,
        data: {
          kind: "found",
          status: "pending_review",
          updated_at: V1,
          links,
          video: { unit, video_url: VIDEO_URL },
        },
      });

    it.each(["yeni_medya", "animasyon"])(
      "%s: çalışan bağlantı yoksa ürünün videosu kontrol edilip `video` türüyle imzalanır",
      async (unit) => {
        withVideo(unit);
        await publish_product(PRODUCT_ID, V1, {}, false);
        expect(checkLink).toHaveBeenCalledWith("live_demo", VIDEO_URL);
        const proof = JSON.parse(call_publish_product.mock.calls[0][1]);
        expect(proof.linkType).toBe("video");
      },
    );

    it.each(["yazilim", null])("%s biriminde video kanıtı yok; RPC çağrılmaz", async (unit) => {
      withVideo(unit);
      await publish_product(PRODUCT_ID, V1, {}, true);
      expect(checkLink).not.toHaveBeenCalled();
      expect(call_publish_product).not.toHaveBeenCalled();
    });

    it("çalışan demo bağlantısı varsa bugünkü kanıt gönderilir, video kontrol edilmez", async () => {
      withVideo("animasyon", [DEMO]);
      await publish_product(PRODUCT_ID, V1, {}, false);
      expect(checkLink.mock.calls).toEqual([["live_demo", DEMO.url]]);
      expect(JSON.parse(call_publish_product.mock.calls[0][1]).linkType).toBe("live_demo");
    });

    it("demo bağlantısı varsa çalışmasa da video kontrol edilmez, RPC çağrılmaz", async () => {
      withVideo("yeni_medya", [DEMO]);
      checkLink.mockResolvedValue("failed");
      await publish_product(PRODUCT_ID, V1, {}, false);
      expect(checkLink.mock.calls).toEqual([["live_demo", DEMO.url]]);
      expect(call_publish_product).not.toHaveBeenCalled();
    });

    it("videoya ulaşılamazsa RPC çağrılmaz", async () => {
      withVideo("animasyon");
      checkLink.mockResolvedValue("failed");
      await publish_product(PRODUCT_ID, V1, {}, true);
      expect(call_publish_product).not.toHaveBeenCalled();
    });

    it("revizyon onayında da ürünün videosu `video` türüyle imzalanır", async () => {
      get_revision_candidate.mockResolvedValue({
        ok: true,
        data: {
          kind: "found",
          product_id: PRODUCT_ID,
          revision_status: "pending",
          revision_updated_at: RV1,
          product_status: "published",
          product_updated_at: V1,
          links: [],
          video: { unit: "animasyon", video_url: VIDEO_URL },
        },
      });
      await approve_product_revision(REVISION_ID, RV1, {}, false);
      const proof = JSON.parse(call_approve_product_revision.mock.calls[0][1]);
      expect(proof.linkType).toBe("video");
    });
  });

  it.each([undefined, "", "a".repeat(31)])(
    "anahtar yok ya da kısa (%j) → onay kapalı; aday okunmaz, RPC çağrılmaz",
    async (key) => {
      serverEnv.mockReturnValue({ MARKETPLACE_APPROVAL_PROOF_KEY: key });
      await expect(publish_product(PRODUCT_ID, V1, {}, true)).resolves.toEqual({
        error: "Yayın onayı şu anda kullanılamıyor.",
      });
      expect(get_publish_candidate).not.toHaveBeenCalled();
      expect(checkLink).not.toHaveBeenCalled();
      expect(call_publish_product).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["durum değişmiş", { status: "draft", updated_at: V1 }],
    [
      "sürüm metni farklı (aynı an, farklı yazım)",
      { status: "pending_review", updated_at: "2026-12-08T10:00:00.123456Z" },
    ],
  ])("%s → bilgi verilir, RPC çağrılmaz", async (_name, product) => {
    get_publish_candidate.mockResolvedValue({
      ok: true,
      data: { kind: "found", links: [DEMO], video: NO_VIDEO, ...product },
    });
    await expect(publish_product(PRODUCT_ID, V1, {}, true)).resolves.toEqual({
      error: STALE,
      stale: true,
    });
    expect(call_publish_product).not.toHaveBeenCalled();
  });

  it("geçersiz girdi → istek reddedilir, yetkiden sonra hiçbir şey okunmaz", async () => {
    await expect(publish_product("x", V1, {}, true)).resolves.toEqual({
      error: "İstek geçersiz. Sayfayı yenileyip tekrar deneyin.",
    });
    expect(get_publish_candidate).not.toHaveBeenCalled();
  });

  it.each([
    [
      { ok: false, kind: "conflict" },
      { error: STALE, stale: true },
    ],
    [
      { ok: false, kind: "unauthenticated" },
      { error: "Oturumunuz sona ermiş. Yeniden giriş yapıp tekrar deneyin." },
    ],
    [
      { ok: false, kind: "invalid_parameter", error: rpcError("22023") },
      {
        fieldErrors: {
          partner_approved: "Bu ürünün partneri var. Yayımlamak için partner onayını işaretleyin.",
        },
      },
    ],
    [{ ok: false, kind: "not_publishable", error: rpcError("23514") }, { error: NOT_PUBLISHABLE }],
    [
      { ok: false, kind: "rpc", error: rpcError("XX000") },
      { error: "Ürün şu an yayımlanamadı. Biraz sonra tekrar deneyin." },
    ],
  ])("RPC sonucu %j → %j; bildirim tetiklenmez", async (result, state) => {
    call_publish_product.mockResolvedValue(result);
    await expect(publish_product(PRODUCT_ID, V1, {}, false)).resolves.toEqual(state);
    expect(afterTasks).toHaveLength(0);
  });

  it("bildirim yalnız başarıdan sonra; hatası sonucu değiştirmez", async () => {
    notify_decision.mockRejectedValue(new Error("kanal yok"));
    const state = await publish_product(PRODUCT_ID, V1, {}, true);
    expect(notify_decision).not.toHaveBeenCalled();
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]();
    expect(notify_decision).toHaveBeenCalledWith({
      kind: "published",
      product_id: PRODUCT_ID,
      actor_id: USER_ID,
      product_name: "Test Ürünü",
      product_slug: "test-urunu",
    });
    expect(state).toEqual({ success: true, updated_at: V2 });
  });
});

describe("approve_product_revision", () => {
  it("revizyon sürümüyle çağrılır; kanıtta ürünün onay öncesi sürümü ve revizyon imzalanır", async () => {
    const state = await approve_product_revision(REVISION_ID, RV1, {}, false);
    expect(state).toEqual({ success: true, updated_at: V2 });

    const [args, proof] = call_approve_product_revision.mock.calls[0];
    expect(args).toEqual({
      p_revision_id: REVISION_ID,
      p_updated_at: RV1,
      p_partner_approved: false,
    });
    const header = expectValidProof(proof, {
      operation: "approve_product_revision",
      user_id: USER_ID,
      product_id: PRODUCT_ID,
      product_version: V1,
      revision_id: REVISION_ID,
      revision_version: RV1,
      link_type: "app_store",
      url: STORE.url,
    });
    expect(header).toMatchObject({
      productVersion: V1,
      revisionVersion: RV1,
      linkType: "app_store",
    });
    expect(updateTag).toHaveBeenCalledWith("showcase:products");
    expect(updateTag).toHaveBeenCalledWith(`showcase:product-id:${PRODUCT_ID}`);
    expect(updateTag).toHaveBeenCalledWith("showcase:product:test-urunu");
    expect(updateTag).toHaveBeenCalledWith("showcase:collections");
    expect(call_publish_product).not.toHaveBeenCalled();
  });

  it("anahtar yoksa RPC çağrılmaz", async () => {
    serverEnv.mockReturnValue({});
    await approve_product_revision(REVISION_ID, RV1, {}, false);
    expect(call_approve_product_revision).not.toHaveBeenCalled();
  });

  it("hiçbir bağlantı geçmezse RPC çağrılmaz", async () => {
    checkLink.mockResolvedValue("failed");
    await approve_product_revision(REVISION_ID, RV1, {}, false);
    expect(call_approve_product_revision).not.toHaveBeenCalled();
  });

  it.each([
    ["revizyon artık bekliyor değil", { revision_status: "approved" }],
    ["ürün artık yayında değil", { product_status: "unpublished" }],
    ["revizyon sürümü farklı", { revision_updated_at: V2 }],
  ])("%s → bilgi verilir, RPC çağrılmaz", async (_name, change) => {
    const current = (await get_revision_candidate()).data;
    get_revision_candidate.mockResolvedValue({ ok: true, data: { ...current, ...change } });
    await expect(approve_product_revision(REVISION_ID, RV1, {}, true)).resolves.toEqual({
      error: STALE,
      stale: true,
    });
    expect(call_approve_product_revision).not.toHaveBeenCalled();
  });

  it("23514 → iki nedeni de kapsayan mesaj", async () => {
    call_approve_product_revision.mockResolvedValue({
      ok: false,
      kind: "not_publishable",
      error: rpcError("23514"),
    });
    await expect(approve_product_revision(REVISION_ID, RV1, {}, true)).resolves.toEqual({
      error: NOT_PUBLISHABLE,
    });
  });
});

describe("reject_product", () => {
  it("kırpılmış gerekçe ve REVISION_FIELDS sırasındaki alanlarla, başlıksız çağrılır", async () => {
    const state = await reject_product(
      PRODUCT_ID,
      V1,
      {},
      {
        reason: `  ${REASON}  `,
        rejected_fields: ["technologies", "name"],
      },
    );
    expect(state).toEqual({ success: true, updated_at: V2 });
    expect(revalidatePath).toHaveBeenCalledWith("/(program)/review", "layout");
    expect(call_reject_product).toHaveBeenCalledWith({
      p_product_id: PRODUCT_ID,
      p_updated_at: V1,
      p_reason: REASON,
      p_rejected_fields: ["name", "technologies"],
    });
    expect(serverEnv).not.toHaveBeenCalled(); // ret anahtara bağlı değil
    expect(checkLink).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
    await afterTasks[0]();
    expect(notify_decision).toHaveBeenCalledWith({
      kind: "rejected",
      product_id: PRODUCT_ID,
      actor_id: USER_ID,
      reason: REASON,
      rejected_fields: ["name", "technologies"],
    });
  });

  it("anahtar yokken de ret çalışır", async () => {
    serverEnv.mockReturnValue({});
    await reject_product(PRODUCT_ID, V1, {}, { reason: REASON });
    expect(call_reject_product).toHaveBeenCalled();
  });

  it("kısa gerekçe ya da geçersiz alan → RPC çağrılmaz", async () => {
    await expect(
      reject_product(PRODUCT_ID, V1, {}, { reason: "   kısa gerekçe   " }),
    ).resolves.toEqual({ fieldErrors: { reason: "Gerekçe en az 20 karakter olmalı." } });
    await expect(
      reject_product(PRODUCT_ID, V1, {}, { reason: REASON, rejected_fields: ["slug"] }),
    ).resolves.toEqual({ fieldErrors: { rejected_fields: "İşaretlenen alanlar geçersiz." } });
    expect(call_reject_product).not.toHaveBeenCalled();
  });

  it.each([
    [
      { ok: false, kind: "conflict" },
      { error: STALE, stale: true },
    ],
    [
      { ok: false, kind: "unauthenticated" },
      { error: "Oturumunuz sona ermiş. Yeniden giriş yapıp tekrar deneyin." },
    ],
    [
      { ok: false, kind: "invalid_parameter", error: rpcError("22023") },
      { error: "Gerekçe ya da işaretlenen alanlar geçersiz." },
    ],
    [
      { ok: false, kind: "rpc", error: rpcError("XX000") },
      { error: "Geri çevirme şu an kaydedilemedi. Biraz sonra tekrar deneyin." },
    ],
  ])("RPC sonucu %j → %j", async (result, state) => {
    call_reject_product.mockResolvedValue(result);
    await expect(reject_product(PRODUCT_ID, V1, {}, { reason: REASON })).resolves.toEqual(state);
    expect(afterTasks).toHaveLength(0);
  });
});

describe("reject_product_revision", () => {
  it("revizyon kimliği ve sürümüyle çağrılır; ürün sayfası DB'den okunan ürünle yenilenir", async () => {
    await expect(
      reject_product_revision(REVISION_ID, RV1, {}, { reason: REASON, rejected_fields: [] }),
    ).resolves.toEqual({ success: true, updated_at: V2 });
    expect(call_reject_product_revision).toHaveBeenCalledWith({
      p_revision_id: REVISION_ID,
      p_updated_at: RV1,
      p_reason: REASON,
      p_rejected_fields: null,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/(program)/review", "layout");
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(call_reject_product).not.toHaveBeenCalled();
  });

  it("null → bilgi verilir", async () => {
    call_reject_product_revision.mockResolvedValue({ ok: false, kind: "conflict" });
    await expect(
      reject_product_revision(REVISION_ID, RV1, {}, { reason: REASON }),
    ).resolves.toEqual({ error: STALE, stale: true });
  });
});

describe("kendi ekibinin ürünü (PO 10 Ara · T-002)", () => {
  const OWN_TEAM = { error: "Kendi ekibinizin ürünü için karar veremezsiniz" };

  it("dört action'da ön kontrol: RPC ve bağlantı kontrolü çağrılmaz, PO metni döner", async () => {
    isProductMember.mockResolvedValue(true);

    await expect(publish_product(PRODUCT_ID, V1, {}, true)).resolves.toEqual(OWN_TEAM);
    await expect(approve_product_revision(REVISION_ID, RV1, {}, true)).resolves.toEqual(OWN_TEAM);
    await expect(reject_product(PRODUCT_ID, V1, {}, { reason: REASON })).resolves.toEqual(OWN_TEAM);
    await expect(
      reject_product_revision(REVISION_ID, RV1, {}, { reason: REASON }),
    ).resolves.toEqual(OWN_TEAM);

    expect(isProductMember).toHaveBeenCalledTimes(4);
    expect(isProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(checkLink).not.toHaveBeenCalled();
    expect(call_publish_product).not.toHaveBeenCalled();
    expect(call_approve_product_revision).not.toHaveBeenCalled();
    expect(call_reject_product).not.toHaveBeenCalled();
    expect(call_reject_product_revision).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/(program)/review", "layout");
    expect(revalidatePath).toHaveBeenCalledWith(`/products/${PRODUCT_ID}`);
    expect(notify_decision).not.toHaveBeenCalled();
  });

  it('RPC own_team_product → PO metni ("oturum sona erdi" değil); bildirim yok', async () => {
    const own = { ok: false, kind: "own_team_product" };
    call_publish_product.mockResolvedValue(own);
    call_approve_product_revision.mockResolvedValue(own);
    call_reject_product.mockResolvedValue(own);
    call_reject_product_revision.mockResolvedValue(own);

    await expect(publish_product(PRODUCT_ID, V1, {}, true)).resolves.toEqual(OWN_TEAM);
    await expect(approve_product_revision(REVISION_ID, RV1, {}, true)).resolves.toEqual(OWN_TEAM);
    await expect(reject_product(PRODUCT_ID, V1, {}, { reason: REASON })).resolves.toEqual(OWN_TEAM);
    await expect(
      reject_product_revision(REVISION_ID, RV1, {}, { reason: REASON }),
    ).resolves.toEqual(OWN_TEAM);
    expect(afterTasks).toHaveLength(0);
  });

  it("revizyon reddinde ürün kimliği RPC'den önce okunur", async () => {
    await reject_product_revision(REVISION_ID, RV1, {}, { reason: REASON });
    expect(get_revision_candidate).toHaveBeenCalledBefore(call_reject_product_revision);
    expect(isProductMember).toHaveBeenCalledBefore(call_reject_product_revision);
  });
});
