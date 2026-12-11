import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getLatestRejectedRevision,
  getOpenRevision,
  getPublishedRevisionValues,
} from "./revision-queries";

vi.mock("server-only", () => ({}));

// Zincirlenebilir sorgu taklidi: her adım kendini döner, `maybeSingle` sonucu çözer.
const maybeSingle = vi.fn();
type Query = {
  select: (columns: string) => Query;
  eq: (column: string, value: unknown) => Query;
  in: (column: string, values: readonly unknown[]) => Query;
  order: (column: string, options: object) => Query;
  limit: (count: number) => Query;
};
const query = {
  select: vi.fn<Query["select"]>().mockReturnThis(),
  eq: vi.fn<Query["eq"]>().mockReturnThis(),
  in: vi.fn<Query["in"]>().mockReturnThis(),
  order: vi.fn<Query["order"]>().mockReturnThis(),
  limit: vi.fn<Query["limit"]>().mockReturnThis(),
  maybeSingle,
};
const from = vi.fn(() => query);
const schema = vi.fn(() => ({ from }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getOpenRevision", () => {
  it("product_revisions'ta ürün ve açık durumlarla süzer, kolonları açıkça seçer", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await getOpenRevision(PRODUCT_ID);

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledWith("product_revisions");
    expect(query.select).toHaveBeenCalledExactlyOnceWith(
      "id, product_id, status, changes, changed_fields, submitted_at, updated_at",
    );
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("product_id", PRODUCT_ID);
    expect(query.in).toHaveBeenCalledExactlyOnceWith("status", ["draft", "pending"]);
    expect(query.limit).toHaveBeenCalledWith(1);
  });

  it("satır yoksa null döner", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(getOpenRevision(PRODUCT_ID)).resolves.toEqual({ ok: true, data: null });
  });

  it("changes'i ad kümesine göre okur: bilinmeyen anahtar ve türü uymayan değer atılır", async () => {
    maybeSingle.mockResolvedValue({
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        status: "pending",
        changes: {
          name: "Yeni Ad",
          video_url: null,
          technologies: ["react"],
          slug: "baska-adres",
          maturity: "live",
          summary: 42,
          platform: ["web"],
        },
        changed_fields: ["name", "video_url", "technologies", "slug"],
        submitted_at: "2026-12-05T10:00:00Z",
        updated_at: "2026-12-05T10:00:00Z",
      },
      error: null,
    });

    const result = await getOpenRevision(PRODUCT_ID);
    expect(result).toEqual({
      ok: true,
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        status: "pending",
        changes: { name: "Yeni Ad", video_url: null, technologies: ["react"] },
        changed_fields: ["name", "video_url", "technologies"],
        submitted_at: "2026-12-05T10:00:00Z",
        updated_at: "2026-12-05T10:00:00Z",
      },
    });
  });

  it("images'ı görsel listesi kuralıyla okur; changed_fields'ta images kalır (T-008)", async () => {
    const cover = `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000a.webp`;
    const shot = `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000b.png`;
    maybeSingle.mockResolvedValue({
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        status: "draft",
        changes: {
          images: [
            { storage_key: cover, kind: "cover", position: 0 },
            { storage_key: shot, kind: "gallery", position: 1 },
          ],
        },
        changed_fields: ["images"],
        submitted_at: null,
        updated_at: "2026-12-05T10:00:00Z",
      },
      error: null,
    });

    const result = await getOpenRevision(PRODUCT_ID);
    expect(result.ok && result.data?.changes.images).toEqual([
      { storage_key: cover, kind: "cover", position: 0 },
      { storage_key: shot, kind: "gallery", position: 1 },
    ]);
    expect(result.ok && result.data?.changed_fields).toEqual(["images"]);
  });

  it("links'i bağlantı listesi kuralıyla okur, geçersiz listeyi atar ve loglar (T-009)", async () => {
    const row = (links: unknown) => ({
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        status: "draft",
        changes: { links },
        changed_fields: ["links"],
        submitted_at: null,
        updated_at: "2026-12-05T10:00:00Z",
      },
      error: null,
    });
    const docs = { link_type: "docs", title: "Belge", url: "https://docs.ornek.com" };
    const demo = { link_type: "live_demo", title: "Demo", url: "https://demo.ornek.com" };
    maybeSingle.mockResolvedValueOnce(row([docs, demo]));
    const valid = await getOpenRevision(PRODUCT_ID);
    expect(valid.ok && valid.data?.changes.links).toEqual([demo, docs]);

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    maybeSingle.mockResolvedValueOnce(row([demo, demo])); // aynı türden iki bağlantı
    const invalid = await getOpenRevision(PRODUCT_ID);
    expect(invalid.ok && invalid.data?.changes).not.toHaveProperty("links");
    expect(error).toHaveBeenCalled();
  });

  it("geçersiz görsel listesini (başka ürünün klasörü, null) atar ve loglar", async () => {
    const OTHER = "00000000-0000-4000-8000-000000000099";
    for (const images of [
      [
        {
          storage_key: `${OTHER}/00000000-0000-4000-8000-00000000000a.webp`,
          kind: "cover",
          position: 0,
        },
      ],
      null,
    ]) {
      maybeSingle.mockResolvedValueOnce({
        data: {
          id: REVISION_ID,
          product_id: PRODUCT_ID,
          status: "draft",
          changes: { images },
          changed_fields: ["images"],
          submitted_at: null,
          updated_at: "2026-12-05T10:00:00Z",
        },
        error: null,
      });
      const result = await getOpenRevision(PRODUCT_ID);
      expect(result.ok && result.data?.changes).toEqual({});
    }
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it("atılan her anahtarı revizyon id ve anahtar adıyla loglar, değeri loglamaz", async () => {
    maybeSingle.mockResolvedValue({
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        status: "pending",
        changes: {
          name: "Yeni Ad",
          slug: "gizli-deger-slug",
          summary: 42,
          technologies: ["react", 7],
        },
        changed_fields: [],
        submitted_at: null,
        updated_at: "2026-12-05T10:00:00Z",
      },
      error: null,
    });

    await getOpenRevision(PRODUCT_ID);

    const logged = vi.mocked(console.error).mock.calls;
    expect(logged).toHaveLength(3);
    const keys = logged.map(([, details]) => details);
    expect(keys).toEqual([
      { revisionId: REVISION_ID, key: "slug" },
      { revisionId: REVISION_ID, key: "summary" },
      { revisionId: REVISION_ID, key: "technologies" },
    ]);
    for (const [message] of logged) {
      expect(message).toMatch(/^\[product-submission\] readChanges: /);
    }
    const serialized = JSON.stringify(logged);
    expect(serialized).not.toContain("gizli-deger-slug");
    expect(serialized).not.toContain("42");
  });

  it("geçerli changes'te log yazılmaz", async () => {
    maybeSingle.mockResolvedValue({
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        status: "draft",
        changes: { name: "Yeni Ad", partner_id: null, technologies: [] },
        changed_fields: ["name", "partner_id", "technologies"],
        submitted_at: null,
        updated_at: "2026-12-05T10:00:00Z",
      },
      error: null,
    });
    await getOpenRevision(PRODUCT_ID);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("changes nesne değilse boş, changed_fields null ise boş liste", async () => {
    maybeSingle.mockResolvedValue({
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        status: "draft",
        changes: ["name"],
        changed_fields: null,
        submitted_at: null,
        updated_at: "2026-12-05T10:00:00Z",
      },
      error: null,
    });
    const result = await getOpenRevision(PRODUCT_ID);
    expect(result.ok && result.data).toMatchObject({ changes: {}, changed_fields: [] });
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      "[product-submission] readChanges: changes nesne değil",
      { revisionId: REVISION_ID },
    );
  });

  it("hata Türkçe mesajla fail döner, ayrıntı yalnızca loga yazılır", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    await expect(getOpenRevision(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Ürünün güncellemesi şu an yüklenemiyor.",
    });
    expect(console.error).toHaveBeenCalled();
  });

  it("geçersiz id veritabanına gitmeden null döner", async () => {
    await expect(getOpenRevision("abc")).resolves.toEqual({ ok: true, data: null });
    expect(schema).not.toHaveBeenCalled();
  });
});

describe("getLatestRejectedRevision", () => {
  it("rejected durumunu süzer, karar zamanına göre en yenisini alır, changes okumaz", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await getLatestRejectedRevision(PRODUCT_ID);

    expect(from).toHaveBeenCalledWith("product_revisions");
    expect(query.select).toHaveBeenCalledExactlyOnceWith(
      "id, product_id, rejection_reason, rejected_fields, decided_at",
    );
    expect(query.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(query.eq).toHaveBeenCalledWith("status", "rejected");
    expect(query.order).toHaveBeenCalledWith("decided_at", { ascending: false, nullsFirst: false });
    expect(query.limit).toHaveBeenCalledWith(1);
  });

  it("satırı döner; rejected_fields null ise boş liste", async () => {
    maybeSingle.mockResolvedValue({
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        rejection_reason: "Özet yetersiz.",
        rejected_fields: null,
        decided_at: "2026-12-04T09:00:00Z",
      },
      error: null,
    });
    await expect(getLatestRejectedRevision(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        rejection_reason: "Özet yetersiz.",
        rejected_fields: [],
        decided_at: "2026-12-04T09:00:00Z",
      },
    });
  });

  it("hata fail döner", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "boom" } });
    const result = await getLatestRejectedRevision(PRODUCT_ID);
    expect(result.ok).toBe(false);
  });
});

describe("getPublishedRevisionValues", () => {
  const ROW = {
    id: PRODUCT_ID,
    status: "published",
    updated_at: "2026-12-05T09:00:00Z",
    slug: "kampus-rehberi",
    maturity: "beta",
    name: "Kampüs Rehberi",
    summary: "Özet",
    description: "Açıklama",
    category: "education",
    platform: "web",
    source: "program",
    sprint_id: null,
    partner_id: null,
    support_email: "ekip@ornek.com",
    video_url: null,
    product_technologies: [{ technology_code: "react" }, { technology_code: "postgres" }],
    product_images: [
      {
        storage_key: `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000c.webp`,
        kind: "gallery",
        position: 5,
      },
      {
        storage_key: `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000a.webp`,
        kind: "cover",
        position: 0,
      },
      {
        storage_key: `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000b.webp`,
        kind: "gallery",
        position: 2,
      },
    ],
    product_links: [
      { link_type: "source_code", title: " Kaynak ", url: "https://git.ornek.com/u" },
      { link_type: "eski_tur", title: "Eski", url: "https://eski.ornek.com" },
      { link_type: "live_demo", title: "Demo", url: "https://demo.ornek.com" },
    ],
  };

  it("products'tan silinmemiş ürünü etiketleriyle tek sorguda okur", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await getPublishedRevisionValues(PRODUCT_ID);

    expect(from).toHaveBeenCalledWith("products");
    const columns = query.select.mock.calls[0][0];
    expect(columns).toContain("product_technologies(technology_code)");
    expect(columns).toContain("product_images(storage_key, kind, position)");
    expect(columns).toContain("video_url");
    expect(columns).toContain("product_links(link_type, title, url)");
    expect(columns).toContain("updated_at"); // olgunluk kaydının sürümü (Ö-2)
    expect(query.eq).toHaveBeenCalledWith("id", PRODUCT_ID);
    expect(query.eq).toHaveBeenCalledWith("is_deleted", false);
  });

  it("değerleri ad kümesi biçiminde; slug, maturity ve ürünün sürümünü ayrı döner", async () => {
    maybeSingle.mockResolvedValue({ data: ROW, error: null });
    await expect(getPublishedRevisionValues(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: {
        kind: "found",
        product: {
          id: PRODUCT_ID,
          status: "published",
          updated_at: "2026-12-05T09:00:00Z",
          slug: "kampus-rehberi",
          maturity: "beta",
          values: {
            name: "Kampüs Rehberi",
            summary: "Özet",
            description: "Açıklama",
            category: "education",
            platforms: ["web"],
            source: "program",
            sprint_id: null,
            partner_id: null,
            support_email: "ekip@ornek.com",
            video_url: null,
            technologies: ["react", "postgres"],

            // Kanonik sıra: kapak önce, galeri 1'den ardışık (T-008).
            images: [
              {
                storage_key: `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000a.webp`,
                kind: "cover",
                position: 0,
              },
              {
                storage_key: `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000b.webp`,
                kind: "gallery",
                position: 1,
              },
              {
                storage_key: `${PRODUCT_ID}/00000000-0000-4000-8000-00000000000c.webp`,
                kind: "gallery",
                position: 2,
              },
            ],
            // Bilinmeyen tür atlanır; sıra LINK_TYPES, başlık kırpılmış (T-009).
            links: [
              { link_type: "live_demo", title: "Demo", url: "https://demo.ornek.com" },
              { link_type: "source_code", title: "Kaynak", url: "https://git.ornek.com/u" },
            ],
          },
        },
      },
    });
  });

  it("bulunamayan ya da geçersiz id not_found, hata fail", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(getPublishedRevisionValues(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: { kind: "not_found" },
    });

    await expect(getPublishedRevisionValues("x")).resolves.toEqual({
      ok: true,
      data: { kind: "not_found" },
    });

    maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    const failed = await getPublishedRevisionValues(PRODUCT_ID);
    expect(failed.ok).toBe(false);
  });
});
