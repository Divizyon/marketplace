import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RevisionImage } from "@/shared/revision/revision-fields";

// Sunucu modülleri taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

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

const { loadRevisionImageContext, saveRevisionImageList, REVISION_IMAGE_MESSAGES } =
  await import("./revision-image-save");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
const V1 = "2026-12-09T10:00:00.123456+00:00";
const V2 = "2026-12-09T10:01:00.000000+00:00";
const key = (n: number) =>
  `${PRODUCT_ID}/00000000-0000-4000-8000-${String(n).padStart(12, "0")}.webp`;
const COVER: RevisionImage = { storage_key: key(1), kind: "cover", position: 0 };
const shot = (n: number, position: number): RevisionImage => ({
  storage_key: key(n),
  kind: "gallery",
  position,
});
const LIVE = [COVER, shot(2, 1), shot(3, 2)];

const PRODUCT = { id: PRODUCT_ID, status: "published", values: { images: LIVE } };
const DRAFT = {
  id: REVISION_ID,
  product_id: PRODUCT_ID,
  status: "draft",
  changes: { name: "Yeni Ad", images: [COVER, shot(4, 1), shot(2, 2)] },
  changed_fields: ["name", "images"],
  submitted_at: null,
  updated_at: V1,
};
const SUPABASE = { marker: "server-client" } as never;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getPublishedRevisionValues.mockResolvedValue({
    ok: true,
    data: { kind: "found", product: PRODUCT },
  });
  getOpenRevision.mockResolvedValue({ ok: true, data: null });
  saveProductRevision.mockResolvedValue({ ok: true, data: { id: REVISION_ID, updated_at: V2 } });
});

describe("loadRevisionImageContext", () => {
  it("açık revizyon yokken yayındaki listeyle açılır (sürüm null olmalı)", async () => {
    await expect(loadRevisionImageContext(PRODUCT_ID, null)).resolves.toEqual({
      ok: true,
      data: { published: PRODUCT, draft: null, images: LIVE, revisionUpdatedAt: null },
    });
    await expect(loadRevisionImageContext(PRODUCT_ID, V1)).resolves.toMatchObject({
      ok: false,
      status: 409,
      error: REVISION_IMAGE_MESSAGES.conflict,
    });
  });

  it("taslak revizyonda önerilen listeyle açılır; bilinen sürüm güncel olmalı", async () => {
    getOpenRevision.mockResolvedValue({ ok: true, data: DRAFT });
    await expect(loadRevisionImageContext(PRODUCT_ID, V1)).resolves.toMatchObject({
      ok: true,
      data: { draft: DRAFT, images: DRAFT.changes.images },
    });
    for (const known of [null, V2]) {
      await expect(loadRevisionImageContext(PRODUCT_ID, known)).resolves.toMatchObject({
        ok: false,
        status: 409,
        error: REVISION_IMAGE_MESSAGES.conflict,
      });
    }
  });

  it("aynı milisaniyede farklı mikrosaniyeli sürüm 409'dur (#79 inceleme regresyonu)", async () => {
    // V1 = ...10:00:00.123456; istemci aynı milisaniyedeki daha eski sürümü biliyor.
    getOpenRevision.mockResolvedValue({ ok: true, data: DRAFT });
    for (const known of ["2026-12-09T10:00:00.123000+00:00", "2026-12-09T10:00:00.123455+00:00"]) {
      expect(Date.parse(known)).toBe(Date.parse(V1)); // eski karşılaştırma bunları eşit sayardı
      await expect(loadRevisionImageContext(PRODUCT_ID, known)).resolves.toEqual({
        ok: false,
        status: 409,
        error: REVISION_IMAGE_MESSAGES.conflict,
      });
    }
  });

  it("bağlam istemcinin bildiği tam sürümü taşır", async () => {
    getOpenRevision.mockResolvedValue({ ok: true, data: DRAFT });
    const result = await loadRevisionImageContext(PRODUCT_ID, V1);
    expect(result.ok && result.data.revisionUpdatedAt).toBe(V1);
  });

  it("revizyon incelemedeyse kilitli; ürün yayında değilse ya da yoksa reddeder", async () => {
    getOpenRevision.mockResolvedValue({ ok: true, data: { ...DRAFT, status: "pending" } });
    await expect(loadRevisionImageContext(PRODUCT_ID, V1)).resolves.toMatchObject({
      status: 409,
      error: REVISION_IMAGE_MESSAGES.locked,
    });

    getPublishedRevisionValues.mockResolvedValue({
      ok: true,
      data: { kind: "found", product: { ...PRODUCT, status: "unpublished" } },
    });
    await expect(loadRevisionImageContext(PRODUCT_ID, null)).resolves.toMatchObject({
      status: 409,
      error: REVISION_IMAGE_MESSAGES.notPublished,
    });

    getPublishedRevisionValues.mockResolvedValue({ ok: true, data: { kind: "not_found" } });
    await expect(loadRevisionImageContext(PRODUCT_ID, null)).resolves.toMatchObject({
      status: 404,
    });
  });
});

describe("saveRevisionImageList", () => {
  type Draft = Omit<typeof DRAFT, "changes"> & {
    changes: { name?: string; images: RevisionImage[] };
  };
  const context = (draft: Draft | null) => ({
    published: PRODUCT as never,
    draft: draft as never,
    images: draft ? draft.changes.images : LIVE,
    revisionUpdatedAt: draft ? draft.updated_at : null,
  });

  it("ilk kayıt: sürüm null, yalnızca images; hasChanges", async () => {
    const proposed = [COVER, shot(3, 1), shot(2, 2)];
    const result = await saveRevisionImageList(SUPABASE, context(null), proposed);
    expect(saveProductRevision).toHaveBeenCalledWith(SUPABASE, PRODUCT_ID, null, {
      images: proposed,
    });
    expect(result).toEqual({
      ok: true,
      revision: { id: REVISION_ID, updated_at: V2, hasChanges: true },
    });
  });

  it("taslakta görsel dışı değişiklikler korunur, sürüm taslağın sürümü", async () => {
    await saveRevisionImageList(SUPABASE, context(DRAFT), [shot(2, 1)]);
    expect(saveProductRevision).toHaveBeenCalledWith(SUPABASE, PRODUCT_ID, V1, {
      name: "Yeni Ad",
      images: [shot(2, 1)],
    });
  });

  it("liste yayındakine dönerse images çıkar; yalnızca images varsa boş changes kaydedilir", async () => {
    await saveRevisionImageList(SUPABASE, context(DRAFT), LIVE);
    expect(saveProductRevision).toHaveBeenLastCalledWith(SUPABASE, PRODUCT_ID, V1, {
      name: "Yeni Ad",
    });

    const onlyImages = { ...DRAFT, changes: { images: DRAFT.changes.images } };
    const result = await saveRevisionImageList(SUPABASE, context(onlyImages), LIVE);
    expect(saveProductRevision).toHaveBeenLastCalledWith(SUPABASE, PRODUCT_ID, V1, {});
    expect(result).toMatchObject({ ok: true, revision: { hasChanges: false } });
  });

  it("RPC önkoşulu sunucunun okuduğu değil, istemcinin bildiği sürümdür", async () => {
    const KNOWN = "2026-12-09T10:00:00.123455+00:00";
    await saveRevisionImageList(SUPABASE, { ...context(DRAFT), revisionUpdatedAt: KNOWN }, [COVER]);
    expect(saveProductRevision.mock.calls[0][2]).toBe(KNOWN);
  });

  it("açık revizyon yokken değişiklik yoksa kayıt açılmaz", async () => {
    const result = await saveRevisionImageList(SUPABASE, context(null), LIVE);
    expect(result).toEqual({ ok: false, status: 409, error: REVISION_IMAGE_MESSAGES.noChanges });
    expect(saveProductRevision).not.toHaveBeenCalled();
  });

  it.each([
    [{ ok: false, kind: "conflict" }, 409, REVISION_IMAGE_MESSAGES.conflict],
    [
      { ok: false, kind: "rpc", error: { code: "23505", message: "x" } },
      409,
      REVISION_IMAGE_MESSAGES.conflict,
    ],
    [
      { ok: false, kind: "rpc", error: { code: "22023", message: "x" } },
      422,
      REVISION_IMAGE_MESSAGES.invalid,
    ],
    [
      { ok: false, kind: "rpc", error: { code: "XX000", message: "x" } },
      500,
      REVISION_IMAGE_MESSAGES.failed,
    ],
  ])("hata eşlemesi %#", async (rpc, status, error) => {
    saveProductRevision.mockResolvedValue(rpc);
    await expect(saveRevisionImageList(SUPABASE, context(DRAFT), [COVER])).resolves.toEqual({
      ok: false,
      status,
      error,
    });
  });
});
